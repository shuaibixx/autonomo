// HTTP API + job runner + storefront. The autonomous loop:
// upload -> (pay if needed) -> guard -> fulfill -> deliver (API/email/webhook).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.mjs';
import { ledger } from './ledger.mjs';
import { services, listServices } from './services.mjs';
import { check } from './guard.mjs';
import * as llm from './llm.mjs';
import { deliverEmail, deliverWebhook } from './deliver.mjs';
import { createCheckout, handleStripeWebhook, setCreditsAddedHook, alipayEnabled, createAlipayCheckout, handleAlipayNotify } from './billing.mjs';
import { scan } from './radar.mjs';
import { landingHtml, seoPages, seoPageHtml, sitemapXml } from './seo.mjs';
import { buildOpenApiSpec } from './openapi.mjs';
import { storefrontHtml } from './webui.mjs';

const filesDir = path.join(config.dataDir, 'files');
fs.mkdirSync(filesDir, { recursive: true });

// Static files served at site root: Google/Bing/Baidu verification files,
// robots.txt, favicon, etc. Put them in the `public/` folder.
const publicDir = path.join(config.dataDir, '..', 'public');
fs.mkdirSync(publicDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const queue = [];
let running = 0;
const CONCURRENCY = 1;

async function pump() {
  while (queue.length && running < CONCURRENCY) {
    const id = queue.shift();
    running++;
    runJob(id).finally(() => { running--; pump(); });
  }
}
function enqueue(id) { queue.push(id); pump(); }

// After credits land (Stripe webhook / mock top-up), auto-run waiting jobs.
async function settlePending(accountId) {
  for (const j of ledger.listJobs()) {
    if (j.accountId !== accountId || j.status !== 'awaiting_payment') continue;
    const acc = ledger.getAccount(accountId);
    if (!acc || acc.credits < j.priceUsd) continue;
    if (ledger.reserve(accountId, j.priceUsd)) {
      await ledger.updateJob(j.id, { status: 'queued' });
      enqueue(j.id);
    }
  }
}
setCreditsAddedHook(settlePending);

async function runJob(id) {
  const job = ledger.getJob(id);
  const svc = services[job.service];
  if (!svc) {
    await ledger.updateJob(id, { status: 'failed', error: 'unknown service' });
    await ledger.release(job.accountId, job.priceUsd);
    ledger.entry({ type: 'refund', account: job.accountId, usd: job.priceUsd, note: id });
    return;
  }

  const verdict = check(svc);
  if (!verdict.allowed) {
    await ledger.updateJob(id, { status: 'declined', error: verdict.reason });
    await ledger.release(job.accountId, job.priceUsd);
    ledger.entry({ type: 'refund', account: job.accountId, usd: job.priceUsd, note: id + ' guard' });
    await deliverEmail(job.email, `Autonomo: job declined`, `Job ${id} (${svc.name}) was declined by the margin guard: ${verdict.reason}. No charge.`);
    return;
  }

  try {
    const result = await svc.handler(job.payload, llm);
    if (!result.ok) {
      await ledger.updateJob(id, { status: 'failed', error: result.error });
      await ledger.release(job.accountId, job.priceUsd);
      ledger.entry({ type: 'refund', account: job.accountId, usd: job.priceUsd, note: id + ' handler' });
      return;
    }
    const usage = result.usage || { inTok: 0, outTok: 0, cost: 0, mock: false };
    const cost = usage.cost + config.guard.fixedCostPerJob;
    const output = String(result.output || '').slice(0, 200000);

    let outputFile = null;
    const attachments = [];
    if (result.outputFile) {
      const saved = `${id}_${sanitize(result.outputFile.filename)}`;
      fs.writeFileSync(path.join(filesDir, saved), result.outputFile.buffer);
      outputFile = {
        filename: saved,
        downloadName: result.outputFile.filename,
        contentType: result.outputFile.contentType,
      };
      attachments.push({
        filename: result.outputFile.filename,
        content: result.outputFile.buffer,
        contentType: result.outputFile.contentType,
      });
    }

    await ledger.updateJob(id, {
      status: 'done',
      output,
      meta: result.meta || null,
      usage: { inTok: usage.inTok, outTok: usage.outTok, mock: usage.mock },
      costUsd: round4(cost),
      profitUsd: round4(job.priceUsd - cost),
      outputFile,
    });
    ledger.entry({ type: 'revenue', account: job.accountId, usd: job.priceUsd, note: id });
    ledger.entry({ type: 'cost', account: job.accountId, usd: cost, note: id });
    await deliverEmail(
      job.email,
      `Autonomo: job ${id} completed`,
      `Your job completed.\n\nService: ${svc.name}\nResult: ${output.slice(0, 4000)}\n\n` +
        (outputFile ? `Download: ${publicBase()}/jobs/${id}/file` : ''),
      attachments,
    );
    await deliverWebhook(job.webhook, {
      jobId: id, status: 'done', output,
      fileUrl: outputFile ? `${publicBase()}/jobs/${id}/file` : null,
    });
  } catch (e) {
    await ledger.updateJob(id, { status: 'failed', error: String(e?.message || e) });
    await ledger.release(job.accountId, job.priceUsd);
    ledger.entry({ type: 'refund', account: job.accountId, usd: job.priceUsd, note: id + ' error' });
  }
}

let publicBase = () => `http://127.0.0.1:${config.port}`;
export function setPublicBase(fn) { publicBase = fn; }

function sanitize(name) {
  return String(name).replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);
}

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  const text = raw.toString('utf8');
  const ct = (req.headers['content-type'] || '').toLowerCase();
  let json = {}, form = null;
  if (ct.includes('application/x-www-form-urlencoded')) {
    form = Object.fromEntries(new URLSearchParams(text));
    json = form;
  } else {
    json = raw.length ? safeJson(text) : {};
  }
  return { raw, json, form };
}
function safeJson(s) { try { return JSON.parse(s); } catch { return {}; } }

function adminOk(req) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return true;
  return req.headers['x-admin-token'] === token;
}

export function startServer() {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${config.port}`);
    const p = url.pathname;
    try {
      if (p === '/health' && req.method === 'GET') {
        return send(res, 200, { ok: true, mode: config.mockMode ? 'mock' : 'live', uptimeS: Math.round(process.uptime()), stats: ledger.stats() });
      }
      if (p === '/services' && req.method === 'GET') {
        return send(res, 200, { services: listServices() });
      }
      if (p === '/openapi.json' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify(buildOpenApiSpec(), null, 2));
      }
      if (p === '/' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(storefrontHtml(config.mockMode));
      }
      if (p.startsWith('/landing/') && req.method === 'GET') {
        const svc = services[p.slice(9)];
        if (!svc) return send(res, 404, { error: 'not found' });
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(landingHtml(svc));
      }
      if (p.startsWith('/s/') && req.method === 'GET') {
        const page = seoPages.find(x => x.slug === p.slice(3));
        if (!page) return send(res, 404, { error: 'not found' });
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(seoPageHtml(page));
      }
      if (p === '/sitemap.xml' && (req.method === 'GET' || req.method === 'HEAD')) {
        const host = req.headers['x-forwarded-host'] || req.headers.host || `127.0.0.1:${config.port}`;
        const scheme = req.headers['x-forwarded-proto'] || 'http';
        res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
        return res.end(sitemapXml(`${scheme}://${host}`));
      }
      if (req.method === 'GET') {
        // static files from public/ (verification files, robots.txt, ...)
        const rel = p === '/' ? '/index.html' : p;
        const safe = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
        const fp = path.join(publicDir, safe);
        if (fp.startsWith(publicDir) && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
          res.writeHead(200, {
            'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream',
            'Content-Length': fs.statSync(fp).size,
          });
          return fs.createReadStream(fp).pipe(res);
        }
      }
      if (p === '/jobs' && req.method === 'POST') {
        const { raw, json } = await readBody(req);
        if (raw.length > 16 * 1024 * 1024) return send(res, 413, { error: 'body too large (max 16 MB)' });
        const svc = services[json.service];
        if (!svc) return send(res, 400, { error: 'unknown service', services: listServices().map(s => s.id) });
        const viaRapidApi = config.rapidapi.secret &&
          req.headers['x-rapidapi-proxy-secret'] === config.rapidapi.secret;
        const accountId = viaRapidApi
          ? String(req.headers['x-rapidapi-user'] || 'rapidapi-user')
          : String(json.accountId || 'anon');
        const jobCommon = {
          accountId, service: svc.id, priceUsd: svc.priceUsd,
          payload: json.payload || {},
          email: json.email || null,
          webhook: json.webhook || null,
          channel: viaRapidApi ? 'rapidapi' : 'direct',
        };
        if (!viaRapidApi) {
          const acc = ledger.ensureAccount(accountId);
          if (acc.credits < svc.priceUsd) {
            const job = ledger.createJob({ ...jobCommon, status: 'awaiting_payment' });
            let checkout = null;
            if (!config.mockMode) {
              checkout = await createCheckout(accountId, Math.max(1, Math.ceil(svc.priceUsd)));
            }
            return send(res, 402, {
              jobId: job.id,
              status: 'awaiting_payment',
              priceUsd: svc.priceUsd,
              hint: 'After payment the job runs automatically.',
              checkout: checkout || { mock: true, note: 'mock mode: POST /checkout with this accountId to credit and auto-run' },
            });
          }
          if (!ledger.reserve(accountId, svc.priceUsd)) return send(res, 402, { error: 'reservation failed' });
        } else {
          ledger.ensureAccount(accountId);
        }
        const job = ledger.createJob({ ...jobCommon, status: 'queued' });
        enqueue(job.id);
        return send(res, 202, { jobId: job.id, status: 'queued', priceUsd: job.priceUsd });
      }
      if (p.startsWith('/jobs/') && req.method === 'GET') {
        const id = p.slice(6);
        if (id === '') return send(res, 400, { error: 'missing job id' });
        if (id.endsWith('/file')) {
          const job = ledger.getJob(id.slice(0, -5));
          if (!job || !job.outputFile) return send(res, 404, { error: 'no file for this job' });
          const fp = path.join(filesDir, job.outputFile.filename);
          if (!fs.existsSync(fp)) return send(res, 404, { error: 'file missing' });
          res.writeHead(200, {
            'Content-Type': job.outputFile.contentType,
            'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(job.outputFile.downloadName)}`,
            'Content-Length': fs.statSync(fp).size,
          });
          return fs.createReadStream(fp).pipe(res);
        }
        const job = ledger.getJob(id);
        if (!job) return send(res, 404, { error: 'not found' });
        return send(res, 200, {
          id: job.id, status: job.status, service: job.service, priceUsd: job.priceUsd,
          createdAt: job.createdAt, error: job.error, meta: job.meta,
          output: job.output || null,
          fileUrl: job.outputFile ? `/jobs/${id}/file` : null,
        });
      }
      if (p === '/checkout' && req.method === 'POST') {
        const { json } = await readBody(req);
        const credits = Number(json.credits || 0);
        const accountId = String(json.accountId || 'anon');
        if (credits <= 0) return send(res, 400, { error: 'credits must be > 0' });
        if (config.mockMode) {
          await ledger.addCredits(accountId, credits, 'mock topup');
          await settlePending(accountId);
          return send(res, 200, { mock: true, credits: ledger.getAccount(accountId).credits });
        }
        if (alipayEnabled()) {
          const out = await createAlipayCheckout(accountId, credits);
          return send(res, 200, { url: out.url, channel: 'alipay' });
        }
        const out = await createCheckout(accountId, credits);
        return send(res, 200, out);
      }
      if (p === '/alipay/notify' && req.method === 'POST') {
        const { form } = await readBody(req);
        const out = await handleAlipayNotify(form || {});
        if (!out.ok) return send(res, 200, 'failure');
        return send(res, 200, 'success');
      }
      if (p === '/webhooks/stripe' && req.method === 'POST') {
        const { raw } = await readBody(req);
        const out = await handleStripeWebhook(raw.toString('utf8'), req.headers['stripe-signature'] || '');
        return send(res, 200, out);
      }
      if (p === '/admin/topup' && req.method === 'POST') {
        if (!adminOk(req)) return send(res, 401, { error: 'admin token required' });
        if (!config.mockMode) return send(res, 400, { error: 'use Stripe checkout in live mode' });
        const { json } = await readBody(req);
        const accountId = String(json.accountId || 'anon');
        await ledger.addCredits(accountId, Number(json.credits || 0), 'admin topup');
        await settlePending(accountId);
        return send(res, 200, { account: ledger.getAccount(accountId) });
      }
      if (p === '/admin/ledger' && req.method === 'GET') {
        if (!adminOk(req)) return send(res, 401, { error: 'admin token required' });
        return send(res, 200, { stats: ledger.stats(), recent: ledger.entries().slice(-20) });
      }
      if (p === '/radar/run' && req.method === 'POST') {
        return send(res, 200, await scan());
      }
      return send(res, 404, { error: 'not found' });
    } catch (e) {
      return send(res, 500, { error: String(e?.message || e) });
    }
  });

  server.listen(config.port, config.host, () => {
    console.log(`[autonomo] listening on http://${config.host}:${config.port} (mode: ${config.mockMode ? 'mock' : 'live'})`);
  });
  return server;
}

function round4(v) { return Math.round(v * 10000) / 10000; }
