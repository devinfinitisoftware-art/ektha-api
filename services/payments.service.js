import Stripe from "stripe";
import { env } from "../config/env.js";
import { Payment } from "../models/Payment.js";

const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
  apiVersion: "2024-04-10",
});

const PLATFORM_FEE_PERCENT = Number(env.PLATFORM_FEE_PERCENT || 5);
const COUNSELOR_COMMISSION_PERCENT = Number(
  env.COUNSELOR_COMMISSION_PERCENT || 20
);

/**
 * Compute all fee splits from a base session price.
 * baseCents = counselor hourlyRate * hours * 100
 */
export function computeAmounts(baseCents) {
  const platformFeeAmount = Math.round(
    baseCents * (PLATFORM_FEE_PERCENT / 100)
  );
  const commissionAmount = Math.round(
    baseCents * (COUNSELOR_COMMISSION_PERCENT / 100)
  );

  const applicationFeeAmount = platformFeeAmount + commissionAmount;
  const counselorPayoutAmount = baseCents - commissionAmount;
  const totalChargeAmount = baseCents + platformFeeAmount;

  return {
    sessionAmount: baseCents,
    platformFeePercent: PLATFORM_FEE_PERCENT,
    platformFeeAmount,
    commissionPercent: COUNSELOR_COMMISSION_PERCENT,
    commissionAmount,
    applicationFeeAmount,
    counselorPayoutAmount,
    totalChargeAmount,
  };
}

/**
 * Charge the student immediately when booking is created.
 * Returns { payment, intent }.
 */
export async function createBookingPayment({
  studentId,
  counselorId,
  serviceId,
  baseAmountCents,
  paymentMethodId,
  currency = "usd",
  metadata = {},
}) {
  const amounts = computeAmounts(baseAmountCents);

  const intent = await stripe.paymentIntents.create({
    amount: amounts.totalChargeAmount,
    currency,
    payment_method: paymentMethodId,      // e.g. "pm_card_visa"
    confirm: true,

    // IMPORTANT: restrict to card so Stripe won't require return_url
    payment_method_types: ["card"],

    description: "Ektaa counseling session",
    metadata: {
      studentId: String(studentId),
      counselorId: String(counselorId),
      serviceId: serviceId ? String(serviceId) : "",
      ...metadata,
    },
  });

  if (intent.status !== "succeeded") {
    throw {
      status: 402,
      code: "PAYMENT_NOT_SUCCEEDED",
      message: `Stripe payment status is ${intent.status}`,
    };
  }

  const payment = await Payment.create({
    studentId,
    counselorId,
    serviceId,
    provider: "stripe",
    providerPaymentIntentId: intent.id,
    providerPaymentMethodId: paymentMethodId,
    providerStatus: intent.status,
    currency,

    sessionAmount: amounts.sessionAmount,
    totalChargeAmount: amounts.totalChargeAmount,

    platformFeePercent: amounts.platformFeePercent,
    platformFeeAmount: amounts.platformFeeAmount,

    commissionPercent: amounts.commissionPercent,
    commissionAmount: amounts.commissionAmount,

    applicationFeeAmount: amounts.applicationFeeAmount,
    counselorPayoutAmount: amounts.counselorPayoutAmount,

    status: "paid",
  });

  return { payment, intent };
}


/**
 * Link Payment to Booking after booking is created.
 */
export async function attachPaymentToBooking(paymentId, bookingId) {
  await Payment.findByIdAndUpdate(paymentId, {
    $set: { bookingId },
  });
}

/**
 * Refund a Payment, full or partial (by percent).
 */
export async function refundPayment({ paymentId, percent, reason }) {
  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw { status: 404, code: "PAYMENT_NOT_FOUND" };
  }

  if (payment.status === "refunded") {
    return payment;
  }

  const pct = Math.max(0, Math.min(100, percent));
  const amountToRefund = Math.round((payment.totalChargeAmount * pct) / 100);

  if (!amountToRefund || !payment.providerPaymentIntentId) {
    return payment; // nothing to do
  }

  const refund = await stripe.refunds.create({
    payment_intent: payment.providerPaymentIntentId,
    amount: amountToRefund,
  });

  payment.refundedAmount += amountToRefund;
  payment.status =
    refund.status === "succeeded" || refund.status === "pending"
      ? "refunded"
      : payment.status;
  payment.providerStatus = refund.status;
  if (reason) payment.refundReason = reason;

  await payment.save();

  return payment;
}
