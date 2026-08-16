// Billing: prepaid credits. Stripe Checkout when configured; Alipay for CN
// merchants; otherwise a mock top-up. Credits are spend budget (1 = $1).
import crypto from 'node:crypto';
import { config } from './config.mjs';
import { ledger } from './ledger.mjs';

// Server registers a hook here: after credits land (payment webhook or mock
// top-up), jobs that were waiting for payment run automatically.
let creditsAddedHook = null;
export function setCreditsAddedHook(fn) { creditsAddedHook = fn; }
export function notifyCreditsAdded(accountId) {
  if (creditsAddedHook) creditsAddedHook(accountId);
}

export function alipayEnabled() {
  return !!(config.alipay.appId && config.alipay.privateKey && config.alipay.publicKey);
}

function b64url(s) {
  return Buffer.from(s, 'utf8').toString('base64url');
}

// out_trade_no encodes the account so the async notify can credit it.
export function alipayOutTradeNo(accountId) {
  return `au_${b64url(accountId)}_${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
}
export function decodeAlipayTradeNo(outTradeNo) {
  const m = String(outTradeNo || '').match(/^au_([A-Za-z0-9_-]+)_/);
  return m ? Buffer.from(m[1], 'base64url').toString('utf8') : null;
}

export async function createAlipayCheckout(accountId, creditsUsd) {
  const { default: AlipaySdk } = await import('alipay-sdk');
  const sdk = new AlipaySdk({
    appId: config.alipay.appId,
    privateKey: config.alipay.privateKey,
    alipayPublicKey: config.alipay.publicKey,
    gateway: config.alipay.gateway,
    signType: 'RSA2',
  });
  const outTradeNo = alipayOutTradeNo(accountId);
  const amount = (creditsUsd).toFixed(2); // 1 credit = $1 budget; CNY shown on Alipay
  const payUrl = await sdk.pageExec('alipay.trade.page.pay', {
    bizContent: {
      out_trade_no: outTradeNo,
      total_amount: amount,
      subject: 'Autonomo 充值 ' + amount,
      product_code: 'FAST_INSTANT_TRADE_PAY',
      notify_url: config.alipay.notifyUrl,
    },
  });
  return { url: payUrl, outTradeNo };
}

export async function handleAlipayNotify(form) {
  if (!alipayEnabled()) return { ok: false, error: 'alipay not configured' };
  const { default: AlipaySdk } = await import('alipay-sdk');
  const sdk = new AlipaySdk({
    appId: config.alipay.appId,
    privateKey: config.alipay.privateKey,
    alipayPublicKey: config.alipay.publicKey,
    gateway: config.alipay.gateway,
    signType: 'RSA2',
  });
  const verified = await sdk.checkNotifySign(form);
  if (!verified) return { ok: false, error: 'bad signature' };
  if (form.trade_status !== 'TRADE_SUCCESS' && form.trade_status !== 'TRADE_FINISHED') {
    return { ok: true, handled: false, status: form.trade_status };
  }
  const accountId = decodeAlipayTradeNo(form.out_trade_no);
  if (!accountId) return { ok: false, error: 'bad out_trade_no' };
  const credits = Number(form.total_amount || 0);
  if (credits <= 0) return { ok: false, error: 'bad amount' };
  await ledger.addCredits(accountId, credits, 'alipay ' + form.trade_no);
  notifyCreditsAdded(accountId);
  return { ok: true, handled: true, accountId, credits };
}

export async function createCheckout(accountId, credits) {
  if (config.mockMode) {
    return { mock: true, message: 'Mock mode: POST /checkout already credited the account.' };
  }
  const { default: Stripe } = await import('stripe');
  const stripe = new Stripe(config.billing.stripeSecret);
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'usd',
        unit_amount: Math.round(credits * config.billing.creditPriceUsd * 100),
        product_data: { name: `${credits} Autonomo credits` },
      },
    }],
    metadata: { accountId, credits: String(credits) },
    success_url: 'http://127.0.0.1:' + config.port + '/?checkout=success',
    cancel_url: 'http://127.0.0.1:' + config.port + '/?checkout=cancel',
  });
  return { url: session.url };
}

export async function handleStripeWebhook(rawBody, signature) {
  const { default: Stripe } = await import('stripe');
  const stripe = new Stripe(config.billing.stripeSecret);
  const event = stripe.webhooks.constructEvent(rawBody, signature, config.billing.stripeWebhookSecret);
  if (event.type === 'checkout.session.completed') {
    const s = event.data.object;
    const credits = Number(s.metadata?.credits || 0);
    if (credits > 0) {
      await ledger.addCredits(s.metadata.accountId, credits, 'stripe ' + s.id);
      notifyCreditsAdded(s.metadata.accountId);
    }
  }
  return { received: event.type };
}
