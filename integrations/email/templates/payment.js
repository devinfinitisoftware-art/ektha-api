import { wrap } from "./layout.js";

export function paymentCaptured({ who, amountCents, currency }) {
  const title = "Payment captured";
  const body = `
    <p>Hello ${who || ""},</p>
    <p>Your session payment of <strong>${(amountCents/100).toFixed(2)} ${currency.toUpperCase()}</strong> was captured successfully.</p>
  `;
  return { subject: title, html: wrap(title, body) };
}

