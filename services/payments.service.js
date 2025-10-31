import { env } from '../config/env.js';
import { StripeProvider } from '../integrations/payments/stripe.js';

const PLATFORM_FEE_PCT = 0.25; // 25%

export function splitAmounts(totalCents) {
  const applicationFee = Math.round(totalCents * PLATFORM_FEE_PCT);
  return { applicationFee, counselorPayoutAmount: totalCents - applicationFee };
}

export async function createEscrowIntent({ amountCents, currency = 'usd' }) {
  if (!env.STRIPE_SECRET_KEY) {
    // Dev no-op
    return { provider: 'stripe', providerRef: 'noop', clientSecret: 'noop', status: 'requires_capture' };
  }
  const intent = await StripeProvider.createIntent({ amount: amountCents, currency });
  return { provider: 'stripe', providerRef: intent.id, clientSecret: intent.client_secret, status: intent.status };
}

export async function capture({ provider, providerRef }) {
  if (provider === 'stripe' && env.STRIPE_SECRET_KEY) {
    const out = await StripeProvider.capture(providerRef);
    return { status: out.status };
  }
  return { status: 'succeeded' };
}

export async function refund({ provider, providerRef, amountCents }) {
  if (provider === 'stripe' && env.STRIPE_SECRET_KEY) {
    const out = await StripeProvider.refund(providerRef, amountCents);
    return { status: out.status };
  }
  return { status: 'refunded' };
}
