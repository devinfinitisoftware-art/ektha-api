import { Document } from "../models/Document.js";
import { Booking } from "../models/Booking.js";
import { normalizeDriveUrl } from "../utils/drive.js";
import { bus, EVENTS } from "../utils/events.js";

/** Ensure student is booking owner; allow counselor/admin for listing */
async function getBooking(bookingId) {
  const b = await Booking.findById(bookingId)
    .select("studentId counselorId status")
    .lean();
  if (!b)
    throw { status: 404, code: "NOT_FOUND", message: "Booking not found" };
  return b;
}

function assertCanList(user, b) {
  const isPart =
    String(b.studentId) === String(user._id) ||
    String(b.counselorId) === String(user._id) ||
    user.role === "admin";
  if (!isPart) throw { status: 403, code: "FORBIDDEN" };
}

function assertStudentOwner(user, b) {
  if (String(b.studentId) !== String(user._id) && user.role !== "admin") {
    throw { status: 403, code: "FORBIDDEN" };
  }
}

function assertCounselor(user, b) {
  if (!(user.role === "admin" || String(b.counselorId) === String(user._id))) {
    throw { status: 403, code: "FORBIDDEN" };
  }
}

/** Share/attach a doc link to booking (student). One counselor at a time. */
export async function shareDocument({
  user,
  bookingId,
  url,
  title,
  mimeType,
  sizeBytes,
}) {
  const b = await getBooking(bookingId);
  assertStudentOwner(user, b);
  if (!["confirmed", "completed"].includes(b.status)) {
    throw {
      status: 400,
      code: "BOOKING_NOT_ACTIVE",
      message: "Share after booking is confirmed",
    };
  }

  const norm = normalizeDriveUrl(url);

  // Upsert student doc by owner+url
  let doc = await Document.findOneAndUpdate(
    { ownerId: user._id, url: norm.url },
    {
      $setOnInsert: {
        ownerId: user._id,
        url: norm.url,
        title: title || null,
        source: norm.source,
        fileId: norm.fileId,
        mimeType: mimeType || null,
        sizeBytes: sizeBytes || null,
      },
    },
    { new: true, upsert: true }
  ).lean();

  // Enforce single active share
  if (doc.shared?.revokedAt == null && doc.shared?.counselorId) {
    const same = String(doc.shared.counselorId) === String(b.counselorId);
    const sameBooking = String(doc.shared.bookingId) === String(bookingId);
    if (!same || !sameBooking) {
      throw {
        status: 409,
        code: "DOC_ALREADY_SHARED",
        message:
          "Document is already shared with another counselor. Revoke first.",
      };
    }
  }

  // Share with current booking's counselor
  await Document.updateOne(
    { _id: doc._id },
    {
      $set: {
        "shared.bookingId": bookingId,
        "shared.counselorId": b.counselorId,
        "shared.sharedAt": new Date(),
        "shared.revokedAt": null,
      },
      ...(title ? { $setOnInsert: { title } } : {}),
    }
  );

  const fresh = await Document.findById(doc._id).lean();

  // Notify counselor
  queueMicrotask(() =>
    bus.emit(EVENTS.DOCUMENT_SHARED, {
      bookingId,
      docId: fresh._id.toString(),
    })
  );

  return fresh;
}

/** List docs shared for a booking (participants & admin) */
export async function listBookingDocs({ user, bookingId }) {
  const b = await getBooking(bookingId);
  assertCanList(user, b);
  return Document.find({
    "shared.bookingId": bookingId,
    "shared.revokedAt": null,
  })
    .select({
      ownerId: 1,
      title: 1,
      url: 1,
      source: 1,
      fileId: 1,
      shared: 1,
      createdAt: 1,
    })
    .sort({ createdAt: -1 })
    .lean();
}

/** Counselor posts feedback (note + optional annotated link) */
export async function addFeedback({
  user,
  bookingId,
  docId,
  note,
  annotatedUrl,
}) {
  const b = await getBooking(bookingId);
  assertCounselor(user, b);

  const doc = await Document.findById(docId).select("shared ownerId").lean();
  if (
    !doc ||
    String(doc.shared?.bookingId) !== String(bookingId) ||
    doc.shared?.revokedAt
  ) {
    throw {
      status: 404,
      code: "DOC_NOT_SHARED",
      message: "Document not shared for this booking",
    };
  }

  await Document.updateOne(
    { _id: docId },
    {
      $push: {
        feedback: {
          counselorId: b.counselorId,
          bookingId,
          note: note.trim(),
          annotatedUrl: annotatedUrl || null,
        },
      },
    }
  );

  const fresh = await Document.findById(docId).lean();

  // Notify student
  queueMicrotask(() =>
    bus.emit(EVENTS.DOCUMENT_FEEDBACK, {
      bookingId,
      docId,
      counselorId: b.counselorId.toString(),
    })
  );

  return fresh;
}

/** Student revokes share */
export async function unshareDocument({ user, bookingId, docId }) {
  const b = await getBooking(bookingId);
  assertStudentOwner(user, b);

  const doc = await Document.findById(docId).select("ownerId shared").lean();
  if (!doc) throw { status: 404, code: "NOT_FOUND" };
  if (String(doc.ownerId) !== String(user._id))
    throw { status: 403, code: "FORBIDDEN" };
  if (
    String(doc.shared?.bookingId) !== String(bookingId) ||
    doc.shared?.revokedAt
  ) {
    // already revoked or different booking
    return { ok: true, already: true };
  }

  await Document.updateOne(
    { _id: docId },
    { $set: { "shared.revokedAt": new Date() } }
  );

  return { ok: true };
}

/** Student’s central list (dashboard) */
export async function listMyDocuments({ userId, page = 1, limit = 20 }) {
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Document.find({ ownerId: userId })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .select({
        title: 1,
        url: 1,
        source: 1,
        fileId: 1,
        shared: 1,
        updatedAt: 1,
      })
      .lean(),
    Document.countDocuments({ ownerId: userId }),
  ]);
  return { items, total, page, limit };
}
