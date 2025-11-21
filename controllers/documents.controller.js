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
