import { env } from '../../config/env.js';

let stripe = null;
if (env.STRIPE_SECRET_KEY) {
  const Stripe = (await import('stripe')).default;
  stripe = new Stripe(env.STRIPE_SECRET_KEY, { apiVersion: '2023-10-16' });
}

export const StripeProvider = {
  async createIntent({ amount, currency }) {
    if (!stripe) return { id: 'noop', client_secret: 'noop', status: 'requires_capture' };
    return stripe.paymentIntents.create({
      amount,
      currency,
      capture_method: 'manual' // escrow style (capture later)
    });
  },
  async capture(paymentIntentId) {
    if (!stripe) return { id: paymentIntentId, status: 'succeeded' };
    return stripe.paymentIntents.capture(paymentIntentId);
  },
  async refund(paymentIntentId, amount) {
    if (!stripe) return { id: 'noop_refund', status: 'refunded' };
    return stripe.refunds.create({ payment_intent: paymentIntentId, amount });
  }
};
