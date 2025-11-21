import { bus, EVENTS } from "../utils/events.js";
import { Notifications } from "../services/notifications.service.js";
import { Booking } from "../models/Booking.js";
import { User } from "../models/User.js";
import {
  notifyUsers,
  createUserNotification,
} from "../services/userNotifications.service.js";

/**
 * Register all notification handlers.
 * Just importing this file once (in server.js) is enough.
 */
function registerNotificationSubscribers() {
  // -----------------------------
  // BOOKING_CONFIRMED
  // -----------------------------
  bus.on(EVENTS.BOOKING_CONFIRMED, async ({ bookingId }) => {
    try {
      // 1) Emails (your previous behavior)
      await Notifications.bookingConfirmed(bookingId).catch(() => {});

      // 2) In-app notifications (student + counselor)
      const booking = await Booking.findById(bookingId)
        .select("studentId counselorId start meetingJoinUrl")
        .lean();
      if (!booking) return;

      const title = "Booking confirmed";
      const message = "Your counseling session has been confirmed.";

      await notifyUsers([booking.studentId, booking.counselorId], {
        type: EVENTS.BOOKING_CONFIRMED,
        title,
        message,
        data: {
          bookingId,
          start: booking.start,
          meetingJoinUrl: booking.meetingJoinUrl || null,
        },
      });
    } catch (err) {
      console.error("[notifications] BOOKING_CONFIRMED handler error:", err);
    }
  });

  // -----------------------------
  // BOOKING_CANCELED
  // -----------------------------
  bus.on(EVENTS.BOOKING_CANCELED, async ({ bookingId, refundPercent }) => {
    try {
      // 1) Emails
      await Notifications.bookingCanceled(bookingId, refundPercent).catch(
        () => {}
      );

      // 2) In-app notifications
      const booking = await Booking.findById(bookingId)
        .select("studentId counselorId start")
        .lean();
      if (!booking) return;

      const title = "Booking canceled";
      const message = `A booking was canceled. Refund: ${refundPercent}%`;

      await notifyUsers([booking.studentId, booking.counselorId], {
        type: EVENTS.BOOKING_CANCELED,
        title,
        message,
        data: {
          bookingId,
          start: booking.start,
          refundPercent,
        },
      });
    } catch (err) {
      console.error("[notifications] BOOKING_CANCELED handler error:", err);
    }
  });

  // -----------------------------
  // PAYMENT_CAPTURED
  // -----------------------------
  bus.on(EVENTS.PAYMENT_CAPTURED, async ({ bookingId }) => {
    try {
      // 1) Emails
      await Notifications.paymentCaptured(bookingId).catch(() => {});

      // 2) In-app notifications
      const booking = await Booking.findById(bookingId)
        .select("studentId counselorId payment.amount payment.currency")
        .lean();
      if (!booking) return;

      const amount = (booking.payment?.amount || 0) / 100;
      const currency = booking.payment?.currency || "usd";

      const title = "Payment captured";
      const message = `Payment of ${amount} ${currency.toUpperCase()} was captured for your session.`;

      await notifyUsers([booking.studentId, booking.counselorId], {
        type: EVENTS.PAYMENT_CAPTURED,
        title,
        message,
        data: {
          bookingId,
          amount,
          currency,
        },
      });
    } catch (err) {
      console.error("[notifications] PAYMENT_CAPTURED handler error:", err);
    }
  });

  // -----------------------------
  // REVIEW_POSTED
  // -----------------------------
  bus.on(EVENTS.REVIEW_POSTED, async ({ counselorId, rating, comment }) => {
    try {
      // 1) Emails (existing behavior)
      await Notifications.reviewPosted({ counselorId, rating, comment }).catch(
        () => {}
      );

      // 2) In-app notification for counselor
      const counselor = await User.findById(counselorId)
        .select("firstName")
        .lean();
      if (!counselor) return;

      const title = "New review received";
      const message = `You received a new review: ${rating}★`;

      await createUserNotification({
        userId: counselorId,
        type: EVENTS.REVIEW_POSTED,
        title,
        message,
        data: { rating, comment },
      });
    } catch (err) {
      console.error("[notifications] REVIEW_POSTED handler error:", err);
    }
  });

  // -----------------------------
  // DOCUMENT_SHARED
  // -----------------------------
  bus.on(EVENTS.DOCUMENT_SHARED, async ({ bookingId, docId }) => {
    try {
      // 1) Emails
      await Notifications.documentShared({ bookingId, docId }).catch(() => {});

      // 2) In-app notification to counselor
      const booking = await Booking.findById(bookingId)
        .select("counselorId studentId")
        .lean();
      if (!booking) return;

      const title = "New document shared";
      const message = "A student shared a new document with you.";

      await createUserNotification({
        userId: booking.counselorId,
        type: EVENTS.DOCUMENT_SHARED,
        title,
        message,
        data: { bookingId, docId },
      });
    } catch (err) {
      console.error("[notifications] DOCUMENT_SHARED handler error:", err);
    }
  });

  // -----------------------------
  // DOCUMENT_FEEDBACK
  // -----------------------------
  bus.on(
    EVENTS.DOCUMENT_FEEDBACK,
    async ({ bookingId, docId, counselorId }) => {
      try {
        // 1) Emails
        await Notifications.documentFeedback({
          bookingId,
          docId,
          counselorId,
        }).catch(() => {});

        // 2) In-app notification to student
        const booking = await Booking.findById(bookingId)
          .select("studentId")
          .lean();
        if (!booking) return;

        const title = "New feedback on your document";
        const message = "Your counselor left feedback on your document.";

        await createUserNotification({
          userId: booking.studentId,
          type: EVENTS.DOCUMENT_FEEDBACK,
          title,
          message,
          data: { bookingId, docId, counselorId },
        });
      } catch (err) {
        console.error("[notifications] DOCUMENT_FEEDBACK handler error:", err);
      }
    }
  );

  // -----------------------------
  // MEETING_CREATED (admin notification when counselor generates meeting)
  // -----------------------------
  bus.on(
    EVENTS.MEETING_CREATED,
    async ({ bookingId, counselorId, joinUrl, startTime }) => {
      try {
        const admins = await User.find({ role: "admin", status: "active" })
          .select("_id")
          .lean();
        if (!admins.length) return;

        const adminIds = admins.map((a) => a._id);

        const title = "New meeting created";
        const message =
          "A counselor created a new Google Meet session for a booking.";

        await notifyUsers(adminIds, {
          type: EVENTS.MEETING_CREATED,
          title,
          message,
          data: {
            bookingId,
            counselorId,
            joinUrl,
            startTime,
          },
        });

        // (Optional) You could also email admins here if you really want
      } catch (err) {
        console.error("[notifications] MEETING_CREATED handler error:", err);
      }
    }
  );
}

// run immediately when file is imported
registerNotificationSubscribers();

export { registerNotificationSubscribers };
