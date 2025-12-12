import path from "node:path";
import { Document } from "../models/Document.js";
import { Booking } from "../models/Booking.js";
import { normalizeDriveUrl } from "../utils/drive.js";
import { bus, EVENTS } from "../utils/events.js";

import { buildKey, putBuffer, presignPut } from "./storage.service.js";
import { compressIfImage } from "../utils/image.js";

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

/** Share/attach a doc link to booking (student). Supports Google Drive or S3 key */
export async function shareDocument({
  user,
  bookingId,
  url,
  s3Key,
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

  let baseDoc = {
    ownerId: user._id,
    title: title || null,
    mimeType: mimeType || null,
    sizeBytes: sizeBytes || null,
  };

  if (s3Key) {
    // S3-backed document
    baseDoc = { ...baseDoc, s3Key, contentType: mimeType || null };
  } else if (url) {
    // Google Drive doc
    const norm = normalizeDriveUrl(url);
    baseDoc = {
      ...baseDoc,
      url: norm.url,
      source: norm.source,
      fileId: norm.fileId,
    };
  } else {
    throw {
      status: 400,
      code: "BAD_REQUEST",
      message: "url or s3Key required",
    };
  }

  // Upsert by (owner + url) or (owner + s3Key)
  // const query = s3Key
  //   ? { ownerId: user._id, s3Key }
  //   : { ownerId: user._id, url: baseDoc.url };
  const query = { ownerId: user._id, url: baseDoc.url };
  let doc = await Document.findOneAndUpdate(
    query,
    { $setOnInsert: baseDoc },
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

  await Document.updateOne(
    { _id: doc._id },
    {
      $set: {
        "shared.bookingId": bookingId,
        "shared.counselorId": b.counselorId,
        "shared.sharedAt": new Date(),
        "shared.revokedAt": null,
        ...(title ? { title } : {}),
      },
    }
  );

  const fresh = await Document.findById(doc._id).lean();

  queueMicrotask(() =>
    bus.emit(EVENTS.DOCUMENT_SHARED, {
      bookingId,
      docId: fresh._id.toString(),
    })
  );

  return fresh;
}

/** Pre-sign for large uploads (client PUT) */
export async function presignBookingDocPut({
  user,
  bookingId,
  contentType,
  ext,
}) {
  const b = await getBooking(bookingId);
  assertStudentOwner(user, b);

  const fileNamePart =
    `doc-${Date.now()}` + (ext ? `.${ext.replace(/^\./, "")}` : "");
  const finalKey = `docs/${user._id}/${bookingId}/${fileNamePart}`;

  const signed = await presignPut({ key: finalKey, contentType });
  return { key: finalKey, url: signed.url, expiresIn: signed.expiresIn };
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
      s3Key: 1,
      contentType: 1,
      sizeBytes: 1,
      shared: 1,
      feedback: 1,
      createdAt: 1,
    })
    .sort({ createdAt: -1 })
    .lean();
}
/** Counselor posts feedback (text OR pre-attached annotated link/key) */
export async function addFeedback({
  user,
  bookingId,
  docId,
  note,
  annotatedUrl,
  annotatedS3Key,
  annotatedContentType,
  annotatedSizeBytes,
}) {
  const b = await getBooking(bookingId);
  assertCounselor(user, b);

  const doc = await Document.findById(docId).select("shared ownerId").lean();
  if (
    !doc ||
    String(doc.shared?.bookingId) !== String(bookingId) ||
    doc.shared?.revokedAt
  ) {
    throw { status: 404, code: "DOC_NOT_SHARED" };
  }

  await Document.updateOne(
    { _id: docId },
    {
      $push: {
        feedback: {
          counselorId: b.counselorId,
          bookingId,
          note: (note || "").trim(),
          annotatedUrl: annotatedUrl || null,
          annotatedS3Key: annotatedS3Key || null,
          annotatedContentType: annotatedContentType || null,
          annotatedSizeBytes: annotatedSizeBytes || null,
        },
      },
    }
  );

  const fresh = await Document.findById(docId).lean();

  queueMicrotask(() =>
    bus.emit(EVENTS.DOCUMENT_FEEDBACK, {
      bookingId,
      docId,
      counselorId: b.counselorId.toString(),
    })
  );

  return fresh;
}

/** Counselor multipart upload of annotated artifact -> compress if image -> S3 -> attach to feedback */
export async function uploadFeedbackArtifactBuffer({
  user,
  bookingId,
  docId,
  buffer,
  originalName,
  contentType,
}) {
  const b = await getBooking(bookingId);
  assertCounselor(user, b);

  const doc = await Document.findById(docId).select("shared ownerId").lean();
  if (
    !doc ||
    String(doc.shared?.bookingId) !== String(bookingId) ||
    doc.shared?.revokedAt
  ) {
    throw { status: 404, code: "DOC_NOT_SHARED" };
  }

  const ext = path.extname(originalName || "").replace(".", "");
  const { buffer: outBuf, contentType: outCT } = await compressIfImage(
    buffer,
    contentType
  );

  const key = `feedback/${user._id}/${bookingId}/ann-${Date.now()}${ext ? "." + ext : ""}`;

  const uploaded = await putBuffer({
    key,
    body: outBuf,
    contentType: outCT || contentType || "application/octet-stream",
    metadata: {
      counselor_id: user._id.toString(),
      booking_id: bookingId.toString(),
      original: originalName || "",
      role: "counselor",
    },
  });

  await Document.updateOne(
    { _id: docId },
    {
      $push: {
        feedback: {
          counselorId: b.counselorId,
          bookingId,
          note: `Annotated file: ${originalName || ""}`,
          annotatedUrl: null,
          annotatedS3Key: uploaded.key,
          annotatedContentType: outCT || contentType || null,
          annotatedSizeBytes: outBuf.length,
        },
      },
    }
  );

  const fresh = await Document.findById(docId).lean();

  queueMicrotask(() =>
    bus.emit(EVENTS.DOCUMENT_FEEDBACK, {
      bookingId,
      docId,
      counselorId: b.counselorId.toString(),
    })
  );

  return { ok: true, doc: fresh };
}

/** Student multipart upload -> compress if image -> S3 -> create doc + share */
export async function uploadBookingDocBuffer({
  user,
  bookingId,
  buffer,
  originalName,
  contentType,
}) {
  const b = await getBooking(bookingId);
  assertStudentOwner(user, b);
  if (!["confirmed", "completed"].includes(b.status)) {
    throw { status: 400, code: "BOOKING_NOT_ACTIVE" };
  }

  const ext = path.extname(originalName || "").replace(".", "");
  // compress for images
  const { buffer: outBuf, contentType: outCT } = await compressIfImage(buffer, contentType);

  const key = buildKey({
    kind: "docs",
    userId: user._id.toString(),
    filename: originalName,
    ext,
  });

  const uploaded = await putBuffer({
    key: `docs/${user._id}/${bookingId}/${key.split("/").pop()}`,
    body: outBuf,
    contentType: outCT || contentType || "application/octet-stream",
    metadata: {
      uploaded_by: user._id.toString(),
      booking_id: bookingId.toString(),
      original: originalName || "",
      role: "student",
    },
  });

  // Persist & share immediately
  const doc = await shareDocument({
    user,
    bookingId,
    s3Key: uploaded.key,
    title: originalName,
    mimeType: outCT || contentType,
    sizeBytes: outBuf.length,
  });

  return { ok: true, doc };
}

/** Student revoke */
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
        s3Key: 1,
        contentType: 1,
        sizeBytes: 1,
        shared: 1,
        updatedAt: 1,
      })
      .lean(),
    Document.countDocuments({ ownerId: userId }),
  ]);
  return { items, total, page, limit };
}




// new
/** Counselor uploads a new document to share with student */
export async function uploadCounselorDocBuffer({
  user,
  bookingId,
  buffer,
  originalName,
  contentType,
}) {
  const b = await getBooking(bookingId);
  assertCounselor(user, b);

  const ext = path.extname(originalName || "").replace(".", "");
  const { buffer: outBuf, contentType: outCT } = await compressIfImage(buffer, contentType);

  const key = `counselor-docs/${user._id}/${bookingId}/${Date.now()}-${Math.random()
    .toString(36)
    .substring(7)}.${ext}`;

  const uploaded = await putBuffer({
    key,
    body: outBuf,
    contentType: outCT || contentType || "application/octet-stream",
    metadata: {
      uploaded_by: user._id.toString(),
      booking_id: bookingId.toString(),
      original: originalName || "",
      role: "counselor",
    },
  });

  // Create document record
  const doc = new Document({
    title: originalName,
    mimeType: outCT || contentType,
    sizeBytes: outBuf.length,
    s3Key: uploaded.key,
    ownerId: user._id,
    uploadedBy: user._id,
    uploadedByRole: "counselor",
    shared: {
      sharedAt: new Date(),
      counselorId: user._id,
      studentId: b.studentId,
      bookingId,
    },
  });

  await doc.save();
  return doc;
}

/** Counselor shares a Google Drive link directly */
export async function shareCounselorDriveDocument({
  user,
  bookingId,
  url,
  title,
}) {
  const b = await getBooking(bookingId);
  assertCounselor(user, b);

  // Normalize Google Drive URL
  const norm = normalizeDriveUrl(url);

  // Create document record
  const doc = new Document({
    title: title || "Google Drive Document",
    url: norm.url,
    source: norm.source,
    fileId: norm.fileId,
    ownerId: user._id,
    uploadedBy: user._id,
    uploadedByRole: "counselor",
    shared: {
      sharedAt: new Date(),
      counselorId: user._id,
      studentId: b.studentId,
      bookingId,
    },
  });

  await doc.save();
  return doc;
}





