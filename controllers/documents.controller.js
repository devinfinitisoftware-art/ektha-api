import { Booking } from "../models/Booking.js";
import { Document } from "../models/Document.js";
import {
  shareDocument,
  listBookingDocs,
  addFeedback,
  unshareDocument,
  listMyDocuments,
  uploadBookingDocBuffer,
  presignBookingDocPut,
  uploadFeedbackArtifactBuffer,
} from "../services/documents.service.js";

export async function postShare(req, res) {
  const { bookingId } = req.params;
  const { s3Key, url, title, mimeType, sizeBytes } = req.body;
  const doc = await shareDocument({
    user: req.user,
    bookingId,
    s3Key,
    url,
    title,
    mimeType,
    sizeBytes,
  });
  res.status(201).json(doc);
}

export async function getBookingDocs(req, res) {
  const { bookingId } = req.params;
  const docs = await listBookingDocs({ user: req.user, bookingId });
  res.json({ items: docs });
}

export async function postFeedback(req, res) {
  const { bookingId, docId } = req.params;
  const { note, annotatedUrl } = req.body;
  const updated = await addFeedback({
    user: req.user,
    bookingId,
    docId,
    note,
    annotatedUrl,
  });
  res.json(updated);
}

export async function postUnshare(req, res) {
  const { bookingId, docId } = req.params;
  const out = await unshareDocument({ user: req.user, bookingId, docId });
  res.json(out);
}

export async function getMyDocs(req, res) {
  const { page = 1, limit = 20 } = req.query;
  const out = await listMyDocuments({
    userId: req.user._id,
    page: Number(page),
    limit: Number(limit),
  });
  res.json(out);
}

/** NEW: Multipart upload (student) -> compress if image -> S3 -> attach to booking */
export async function uploadBookingDoc(req, res) {
  const { bookingId } = req.params;
  const file = req.file;
  if (!file) return res.status(400).json({ error: "NO_FILE" });

  const out = await uploadBookingDocBuffer({
    user: req.user,
    bookingId,
    buffer: file.buffer,
    originalName: file.originalname,
    contentType: file.mimetype,
  });
  res.status(201).json(out);
}

/** NEW: Pre-signed PUT for large client uploads (student) */
export async function presignBookingDoc(req, res) {
  const { bookingId } = req.params;
  const { contentType, ext } = req.body || {};
  if (!contentType)
    return res.status(400).json({ error: "CONTENT_TYPE_REQUIRED" });

  const signed = await presignBookingDocPut({
    user: req.user,
    bookingId,
    contentType,
    ext,
  });
  res.json({ ok: true, ...signed });
}

/** NEW: Counselor uploads annotated artifact (multipart) */
export async function uploadFeedbackArtifact(req, res) {
  const { bookingId, docId } = req.params;
  const file = req.file;
  if (!file) return res.status(400).json({ error: "NO_FILE" });

  const out = await uploadFeedbackArtifactBuffer({
    user: req.user,
    bookingId,
    docId,
    buffer: file.buffer,
    originalName: file.originalname,
    contentType: file.mimetype,
  });
  res.status(201).json(out);
}


// new apis
export async function listDocsSharedByStudents(req, res) {
  const counselorId = req.user._id;

  const docs = await Document.find({
    "shared.counselorId": counselorId,
  })
    .populate("ownerId", "firstName lastName fullName avatarUrl")
    .sort({ updatedAt: -1 });

  res.json({ items: docs });
}

// GET all documents shared by counselors
export async function listDocsSharedByCounselors(req, res) {
  const studentId = req.user._id;

  const bookings = await Booking.find({ studentId })
    .select("_id")
    .lean();

  const bookingIds = bookings.map(b => b._id);

  const docs = await Document.find({
    "shared.bookingId": { $in: bookingIds },
    "shared.revokedAt": null,
  })
    .populate("ownerId", "firstName lastName fullName avatarUrl")
    .sort({ updatedAt: -1 });

  res.json({ items: docs });
}



