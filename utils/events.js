import { EventEmitter } from "node:events";

export const EVENTS = Object.freeze({
  BOOKING_CONFIRMED: "booking.confirmed", // after meeting link saved
  BOOKING_CANCELED: "booking.canceled",
  PAYMENT_CAPTURED: "payment.captured",
  PAYMENT_REFUNDED: "payment.refunded", // optional, if you add partials later
  REVIEW_POSTED: "review.posted",
  MESSAGE_SENT: "message.sent",
  DOCUMENT_SHARED: "document.shared",
  DOCUMENT_FEEDBACK: "document.feedback",
});

class Bus extends EventEmitter {}
export const bus = new Bus();

// Helpful: don’t crash on listener errors
bus.on("error", (err) => {
  console.error("[events] listener error:", err?.message || err);
});
