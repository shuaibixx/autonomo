// Autonomo config: env with safe defaults. Mock mode works with zero setup.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function loadDotEnv() {
  const p = path.join(root, '.env');
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}
loadDotEnv();

const num = (k, d) => {
  const v = Number(process.env[k]);
  return Number.isFinite(v) ? v : d;
};

export const config = {
  port: num('PORT', 8787),
  // Render/Railway/Fly inject PORT; their proxies can only reach 0.0.0.0.
  host: process.env.HOST || '0.0.0.0',
  dataDir: path.join(root, 'data'),
  llm: {
    baseUrl: process.env.LLM_BASE_URL || 'https://api.deepseek.com',
    apiKey: process.env.LLM_API_KEY || '',
    model: process.env.LLM_MODEL || 'deepseek-chat',
    priceInPerM: num('LLM_PRICE_IN_PER_M', 0.27),
    priceOutPerM: num('LLM_PRICE_OUT_PER_M', 1.1),
  },
  vision: {
    baseUrl: process.env.VISION_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKey: process.env.VISION_API_KEY || '',
    model: process.env.VISION_MODEL || 'qwen-vl-plus',
    priceInPerM: num('VISION_PRICE_IN_PER_M', 1.5),
    priceOutPerM: num('VISION_PRICE_OUT_PER_M', 5.0),
  },
  guard: {
    targetMargin: num('TARGET_MARGIN', 0.6),
    fixedCostPerJob: num('FIXED_COST_PER_JOB', 0.001),
  },
  billing: {
    stripeSecret: process.env.STRIPE_SECRET_KEY || '',
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
    creditPriceUsd: num('STRIPE_PRICE_PER_CREDIT_USD', 0.02),
  },
  alipay: {
    appId: process.env.ALIPAY_APP_ID || '',
    privateKey: process.env.ALIPAY_PRIVATE_KEY || '',
    publicKey: process.env.ALIPAY_PUBLIC_KEY || '',
    gateway: process.env.ALIPAY_GATEWAY || 'https://openapi.alipay.com/gateway.do',
    notifyUrl: process.env.ALIPAY_NOTIFY_URL || '',
  },
  delivery: {
    smtpHost: process.env.SMTP_HOST || '',
    smtpPort: num('SMTP_PORT', 465),
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    mailFrom: process.env.MAIL_FROM || 'Autonomo <noreply@example.com>',
  },
  radar: {
    suggestUrl: process.env.RADAR_SUGGEST_URL || 'https://duckduckgo.com/ac/?q=',
    intervalMin: num('RADAR_SCAN_INTERVAL_MIN', 60),
  },
  rapidapi: {
    // If set, requests carrying a matching X-RapidAPI-Proxy-Secret are billed
    // by RapidAPI and skip the internal credit ledger.
    secret: process.env.RAPIDAPI_SECRET || '',
  },
  mockMode: !process.env.STRIPE_SECRET_KEY,
};

fs.mkdirSync(config.dataDir, { recursive: true });
