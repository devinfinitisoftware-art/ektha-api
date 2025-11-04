import {
  shareDocument,
  listBookingDocs,
  addFeedback,
  unshareDocument,
  listMyDocuments,
} from "../services/documents.service.js";

export async function postShare(req, res) {
  const { bookingId } = req.params;
  const { url, title, mimeType, sizeBytes } = req.body;
  const doc = await shareDocument({
    user: req.user,
    bookingId,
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
