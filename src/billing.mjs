// Billing: prepaid credits. Stripe Checkout when configured; otherwise a mock
// top-up endpoint. Credits are spend budget; 1 credit = 1 USD of budget.
import { config } from './config.mjs';
import { ledger } from './ledger.mjs';

// Server registers a hook here: after credits land (Stripe webhook or mock
// top-up), jobs that were waiting for payment run automatically.
let creditsAddedHook = null;
export function setCreditsAddedHook(fn) { creditsAddedHook = fn; }
export function notifyCreditsAdded(accountId) {
  if (creditsAddedHook) creditsAddedHook(accountId);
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
