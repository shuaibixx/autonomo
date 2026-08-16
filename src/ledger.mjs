// Credit ledger + job store + P&L accounting. JSON-file backed, write-serialized.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.mjs';

const file = path.join(config.dataDir, 'ledger.json');

let db = { accounts: {}, jobs: {}, entries: [] };
if (fs.existsSync(file)) {
  try { db = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* start fresh */ }
}

let queue = Promise.resolve();
function persist() {
  queue = queue.then(() => {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, file);
  });
  return queue;
}

export const ledger = {
  ensureAccount(id) {
    if (!db.accounts[id]) db.accounts[id] = { credits: 0, createdAt: new Date().toISOString() };
    return db.accounts[id];
  },
  getAccount(id) {
    return db.accounts[id] || null;
  },
  addCredits(id, credits, note) {
    const a = this.ensureAccount(id);
    a.credits = round2(a.credits + credits);
    this.entry({ type: 'topup', account: id, credits, note });
    return persist();
  },
  reserve(id, amount) {
    const a = this.ensureAccount(id);
    if (a.credits < amount) return false;
    a.credits = round2(a.credits - amount);
    return true;
  },
  release(id, amount) {
    const a = this.ensureAccount(id);
    a.credits = round2(a.credits + amount);
    return persist();
  },
  entry(e) {
    db.entries.push({ ts: new Date().toISOString(), ...e });
    if (db.entries.length > 20000) db.entries = db.entries.slice(-10000);
    return persist();
  },
  createJob(job) {
    const id = 'job_' + crypto.randomBytes(6).toString('hex');
    db.jobs[id] = {
      id, status: 'queued', createdAt: new Date().toISOString(),
      ...job,
    };
    persist();
    return db.jobs[id];
  },
  getJob(id) { return db.jobs[id] || null; },
  listJobs() { return Object.values(db.jobs); },
  entries() { return db.entries; },
  updateJob(id, patch) {
    Object.assign(db.jobs[id], patch, { updatedAt: new Date().toISOString() });
    return persist();
  },
  stats() {
    let revenue = 0, cost = 0, topups = 0, refunds = 0, done = 0, declined = 0, failed = 0;
    for (const e of db.entries) {
      if (e.type === 'revenue') revenue += e.usd;
      if (e.type === 'cost') cost += e.usd;
      if (e.type === 'topup') topups += (e.credits || 0);
      if (e.type === 'refund') refunds += e.usd;
    }
    for (const j of Object.values(db.jobs)) {
      if (j.status === 'done') done++;
      if (j.status === 'declined') declined++;
      if (j.status === 'failed') failed++;
    }
    return { revenue: round4(revenue), cost: round4(cost), profit: round4(revenue - cost),
             topups: round4(topups), refunds: round4(refunds), done, declined, failed,
             activeAccounts: Object.keys(db.accounts).length };
  },
};

function round2(v) { return Math.round(v * 100) / 100; }
function round4(v) { return Math.round(v * 10000) / 10000; }
