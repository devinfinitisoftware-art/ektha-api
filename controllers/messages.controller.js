import {
  listMessages,
  sendMessage,
  markRead,
  unreadCount,
} from "../services/messages.service.js";

export async function getMessages(req, res) {
  const { bookingId } = req.params;
  const { limit, cursor } = req.query;
  const out = await listMessages(req.user, {
    bookingId,
    limit: Number(limit) || 50,
    cursor,
  });
  res.json(out);
}

export async function postMessage(req, res) {
  const { bookingId } = req.params;
  const { text, attachments } = req.body;
  const msg = await sendMessage(req.user, { bookingId, text, attachments });
  res.status(201).json(msg);
}

export async function postReadAck(req, res) {
  const { bookingId } = req.params;
  const at = req.body?.at;
  const out = await markRead(req.user, { bookingId, at });
  res.json(out);
}

export async function getUnreadCount(req, res) {
  const { bookingId } = req.params;
  const out = await unreadCount(req.user, { bookingId });
  res.json(out);
}
