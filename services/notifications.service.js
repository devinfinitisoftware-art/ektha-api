import { sendMail } from "../integrations/email/transporter.js";
import {
  bookingConfirmedStudent,
  bookingConfirmedCounselor,
  bookingCanceled,
} from "../integrations/email/templates/booking.js";
import { paymentCaptured } from "../integrations/email/templates/payment.js";
import { reviewReceived } from "../integrations/email/templates/review.js";
import { docSharedToCounselor, feedbackToStudent } from "../integrations/email/templates/document.js";
import { Booking } from "../models/Booking.js";
import { User } from "../models/User.js";
import { Document } from "../models/Document.js";

export const Notifications = {
  async bookingConfirmed(bookingId) {
    const booking = await Booking.findById(bookingId).lean();
    if (!booking) return;

    const [student, counselor] = await Promise.all([
      User.findById(booking.studentId).select("firstName email").lean(),
      User.findById(booking.counselorId).select("firstName email").lean(),
    ]);

    // Student email
    if (student?.email) {
      const tpl = bookingConfirmedStudent({
        studentName: student.firstName,
        counselorName: counselor?.firstName,
        startISO: booking.start,
        endISO: booking.end,
        joinUrl: booking.meetingJoinUrl || "#",
      });
      await sendMail({
        to: student.email,
        subject: tpl.subject,
        html: tpl.html,
      }).catch(() => {});
    }

    // Counselor email
    if (counselor?.email) {
      const tpl2 = bookingConfirmedCounselor({
        counselorName: counselor.firstName,
        studentName: student?.firstName,
        startISO: booking.start,
        endISO: booking.end,
        joinUrl: booking.meetingJoinUrl || "#",
      });
      await sendMail({
        to: counselor.email,
        subject: tpl2.subject,
        html: tpl2.html,
      }).catch(() => {});
    }
  },

  async bookingCanceled(bookingId, refundPercent = 0) {
    const booking = await Booking.findById(bookingId).lean();
    if (!booking) return;
    const [student, counselor] = await Promise.all([
      User.findById(booking.studentId).select("firstName email").lean(),
      User.findById(booking.counselorId).select("firstName email").lean(),
    ]);

    if (student?.email) {
      const tpl = bookingCanceled({
        who: student.firstName,
        startISO: booking.start,
        refundPercent,
      });
      await sendMail({
        to: student.email,
        subject: tpl.subject,
        html: tpl.html,
      }).catch(() => {});
    }
    if (counselor?.email) {
      const tpl2 = bookingCanceled({
        who: counselor.firstName,
        startISO: booking.start,
        refundPercent,
      });
      await sendMail({
        to: counselor.email,
        subject: tpl2.subject,
        html: tpl2.html,
      }).catch(() => {});
    }
  },

  async paymentCaptured(bookingId) {
    const booking = await Booking.findById(bookingId).lean();
    if (!booking) return;
    const [student, counselor] = await Promise.all([
      User.findById(booking.studentId).select("firstName email").lean(),
      User.findById(booking.counselorId).select("firstName email").lean(),
    ]);
    const amount = booking.payment?.amount || 0;
    const currency = booking.payment?.currency || "usd";

    if (student?.email) {
      const tpl = paymentCaptured({
        who: student.firstName,
        amountCents: amount,
        currency,
      });
      await sendMail({
        to: student.email,
        subject: tpl.subject,
        html: tpl.html,
      }).catch(() => {});
    }
    if (counselor?.email) {
      const tpl2 = paymentCaptured({
        who: counselor.firstName,
        amountCents: booking.payment?.counselorPayoutAmount || amount,
        currency,
      });
      await sendMail({
        to: counselor.email,
        subject: tpl2.subject,
        html: tpl2.html,
      }).catch(() => {});
    }
  },

  async reviewPosted({ counselorId, rating, comment }) {
    const counselor = await User.findById(counselorId)
      .select("firstName email")
      .lean();
    if (!counselor?.email) return;
    const tpl = reviewReceived({
      counselorName: counselor.firstName,
      rating,
      comment,
    });
    await sendMail({
      to: counselor.email,
      subject: tpl.subject,
      html: tpl.html,
    }).catch(() => {});
  },

  async documentShared({ bookingId, docId }) {
    const [booking, doc] = await Promise.all([
      Booking.findById(bookingId).select("counselorId studentId").lean(),
      Document.findById(docId).select("title url").lean(),
    ]);
    if (!booking || !doc) return;

    const [counselor, student] = await Promise.all([
      User.findById(booking.counselorId).select("firstName email").lean(),
      User.findById(booking.studentId).select("firstName email").lean(),
    ]);

    if (counselor?.email) {
      const tpl = docSharedToCounselor({
        counselorName: counselor.firstName,
        studentName: student?.firstName,
        title: doc.title,
        url: doc.url,
      });
      await sendMail({ to: counselor.email, subject: tpl.subject, html: tpl.html }).catch(() => {});
    }
  },

  async documentFeedback({ bookingId, docId, counselorId }) {
    const [booking, doc, counselor] = await Promise.all([
      Booking.findById(bookingId).select("studentId").lean(),
      Document.findById(docId).select("title feedback").lean(),
      User.findById(counselorId).select("firstName email").lean(),
    ]);
    if (!booking || !doc || !counselor) return;

    const student = await User.findById(booking.studentId).select("firstName email").lean();
    if (student?.email) {
      const latest = doc.feedback?.[doc.feedback.length - 1];
      const tpl = feedbackToStudent({
        studentName: student.firstName,
        counselorName: counselor.firstName,
        title: doc.title,
        note: latest?.note || "",
        annotatedUrl: latest?.annotatedUrl || null,
      });
      await sendMail({ to: student.email, subject: tpl.subject, html: tpl.html }).catch(() => {});
    }
  },
};
