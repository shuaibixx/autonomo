// HTTP API + job runner: the autonomous loop (accept -> guard -> fulfill ->
// settle -> deliver). Prepaid credits are reserved before any spend, so a
// decline/refund path always returns the customer's money untouched.
import http from 'node:http';
import { config } from './config.mjs';
import { ledger } from './ledger.mjs';
import { services, listServices } from './services.mjs';
import { check } from './guard.mjs';
import * as llm from './llm.mjs';
import { deliverEmail, deliverWebhook } from './deliver.mjs';
import { createCheckout, handleStripeWebhook } from './billing.mjs';
import { scan } from './radar.mjs';
import { landingHtml } from './seo.mjs';
import { buildOpenApiSpec } from './openapi.mjs';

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
    await ledger.updateJob(id, {
      status: 'done',
      output,
      meta: result.meta || null,
      usage: { inTok: usage.inTok, outTok: usage.outTok, mock: usage.mock },
      costUsd: round4(cost),
      profitUsd: round4(job.priceUsd - cost),
    });
    ledger.entry({ type: 'revenue', account: job.accountId, usd: job.priceUsd, note: id });
    ledger.entry({ type: 'cost', account: job.accountId, usd: cost, note: id });
    await deliverEmail(job.email, `Autonomo: job ${id} completed`, `Your job completed.\n\nService: ${svc.name}\nResult:\n\n${output.slice(0, 8000)}`);
    await deliverWebhook(job.webhook, { jobId: id, status: 'done', output });
  } catch (e) {
    await ledger.updateJob(id, { status: 'failed', error: String(e?.message || e) });
    await ledger.release(job.accountId, job.priceUsd);
    ledger.entry({ type: 'refund', account: job.accountId, usd: job.priceUsd, note: id + ' error' });
  }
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
  return { raw, json: raw.length ? safeJson(raw.toString('utf8')) : {} };
}
function safeJson(s) { try { return JSON.parse(s); } catch { return {}; } }

function adminOk(req) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return true;
  const auth = req.headers['x-admin-token'];
  return auth === token;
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
        const links = Object.values(services)
          .map(s => `<li><a href="/landing/${s.id}">${s.name} — $${s.priceUsd.toFixed(2)}/job</a></li>`)
          .join('\n');
        const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Autonomo — automated data-processing micro-services</title></head><body style="font-family:system-ui;max-width:720px;margin:40px auto;line-height:1.7"><h1>Autonomo</h1><p>Automated micro-services. One flat price per job. Prepaid credits. No humans.</p><ul>${links}</ul><p><a href="/openapi.json">OpenAPI docs</a> &middot; <a href="/services">JSON catalog</a></p></body></html>`;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(html);
      }
      if (p.startsWith('/landing/') && req.method === 'GET') {
        const svc = services[p.slice(9)];
        if (!svc) return send(res, 404, { error: 'not found' });
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(landingHtml(svc));
      }
      if (p === '/jobs' && req.method === 'POST') {
        const { json } = await readBody(req);
        const svc = services[json.service];
        if (!svc) return send(res, 400, { error: 'unknown service', services: listServices().map(s => s.id) });
        // RapidAPI channel: platform already charged the customer, so skip the
        // internal credit ledger and attribute the job to the platform user.
        const viaRapidApi = config.rapidapi.secret &&
          req.headers['x-rapidapi-proxy-secret'] === config.rapidapi.secret;
        const accountId = viaRapidApi
          ? String(req.headers['x-rapidapi-user'] || 'rapidapi-user')
          : String(json.accountId || 'anon');
        if (!viaRapidApi) {
          const acc = ledger.ensureAccount(accountId);
          if (acc.credits < svc.priceUsd) return send(res, 402, { error: 'insufficient credits', credits: acc.credits, priceUsd: svc.priceUsd });
          if (!ledger.reserve(accountId, svc.priceUsd)) return send(res, 402, { error: 'reservation failed' });
        } else {
          ledger.ensureAccount(accountId);
        }
        const job = ledger.createJob({
          accountId, service: svc.id, priceUsd: svc.priceUsd,
          payload: json.payload || {},
          email: json.email || null,
          webhook: json.webhook || null,
          channel: viaRapidApi ? 'rapidapi' : 'direct',
        });
        enqueue(job.id);
        return send(res, 202, { jobId: job.id, status: job.status, priceUsd: job.priceUsd });
      }
      if (p.startsWith('/jobs/') && req.method === 'GET') {
        const job = ledger.getJob(p.slice(6));
        if (!job) return send(res, 404, { error: 'not found' });
        const view = { id: job.id, status: job.status, service: job.service, priceUsd: job.priceUsd, createdAt: job.createdAt, error: job.error, meta: job.meta, output: job.output || null };
        return send(res, 200, view);
      }
      if (p === '/checkout' && req.method === 'POST') {
        const { json } = await readBody(req);
        const credits = Number(json.credits || 0);
        const accountId = String(json.accountId || 'anon');
        if (credits <= 0) return send(res, 400, { error: 'credits must be > 0' });
        if (config.mockMode) {
          await ledger.addCredits(accountId, credits, 'mock topup');
          return send(res, 200, { mock: true, credits: ledger.getAccount(accountId).credits });
        }
        const out = await createCheckout(accountId, credits);
        return send(res, 200, out);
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
        await ledger.addCredits(String(json.accountId || 'anon'), Number(json.credits || 0), 'admin topup');
        return send(res, 200, { account: ledger.getAccount(String(json.accountId || 'anon')) });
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

  server.listen(config.port, '127.0.0.1', () => {
    console.log(`[autonomo] listening on http://127.0.0.1:${config.port} (mode: ${config.mockMode ? 'mock' : 'live'})`);
  });
  return server;
}

function round4(v) { return Math.round(v * 10000) / 10000; }
