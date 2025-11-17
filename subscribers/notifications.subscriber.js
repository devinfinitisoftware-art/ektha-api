import { bus, EVENTS } from "../utils/events.js";
import { Notifications } from "../services/notifications.service.js";

// Booking confirmed (after meeting link saved)
bus.on(EVENTS.BOOKING_CONFIRMED, async ({ bookingId }) => {
  await Notifications.bookingConfirmed(bookingId);
});

// Booking canceled (send refund % info)
bus.on(EVENTS.BOOKING_CANCELED, async ({ bookingId, refundPercent }) => {
  await Notifications.bookingCanceled(bookingId, refundPercent);
});

// Payment captured
bus.on(EVENTS.PAYMENT_CAPTURED, async ({ bookingId }) => {
  await Notifications.paymentCaptured(bookingId);
});

// Review posted
bus.on(EVENTS.REVIEW_POSTED, async ({ counselorId, rating, comment }) => {
  await Notifications.reviewPosted({ counselorId, rating, comment });
});

bus.on(EVENTS.DOCUMENT_SHARED, async ({ bookingId, docId }) => {
  await Notifications.documentShared({ bookingId, docId });
});

bus.on(EVENTS.DOCUMENT_FEEDBACK, async ({ bookingId, docId, counselorId }) => {
  await Notifications.documentFeedback({ bookingId, docId, counselorId });
});