import { Booking } from "../models/Booking.js";
import { Message } from "../models/Message.js";
import { MessageRead } from "../models/MessageRead.js";
import { decodeCursor, encodeCursor } from "../utils/cursor.js";

/** Ensure user is participant (student or counselor) or admin. Also ensure room is post-hire. */
export async function assertCanAccessRoom(user, bookingId) {
  const b = await Booking.findById(bookingId)
    .select("studentId counselorId status")
    .lean();
  if (!b)
    throw { status: 404, code: "NOT_FOUND", message: "Booking not found" };

  const isAdmin = user.role === "admin";
  const isParticipant =
    String(b.studentId) === String(user._id) ||
    String(b.counselorId) === String(user._id);

  if (!isAdmin && !isParticipant) {
    throw { status: 403, code: "FORBIDDEN", message: "Not a participant" };
  }
  // Only allow messaging for confirmed/completed sessions
  if (!isAdmin && !["confirmed", "completed"].includes(b.status)) {
    throw {
      status: 400,
      code: "ROOM_NOT_ACTIVE",
      message: "Room opens after booking is confirmed",
    };
  }
  return b;
}

export async function listMessages(user, { bookingId, limit = 50, cursor }) {
  await assertCanAccessRoom(user, bookingId);
  const where = { bookingId };
  const c = decodeCursor(cursor);

  if (c) {
    // pagination: fetch older than cursor (descending order)
    where.$or = [
      { createdAt: { $lt: c.t } },
      { createdAt: c.t, _id: { $lt: c.id } },
    ];
  }

  const items = await Message.find(where)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .select({
      bookingId: 1,
      senderId: 1,
      text: 1,
      attachments: 1,
      createdAt: 1,
    })
    .lean();

  const nextCursor = items.length
    ? encodeCursor(items[items.length - 1])
    : null;
  // Return ascending for UI convenience if you prefer:
  // const asc = [...items].reverse();

  return { items, nextCursor };
}

export async function sendMessage(user, { bookingId, text, attachments }) {
  const b = await assertCanAccessRoom(user, bookingId);

  const msg = await Message.create({
    bookingId,
    senderId: user._id,
    text: text.trim(),
    attachments: attachments || [],
  });

  // Update sender read state (they've read up to their own message time)
  await MessageRead.updateOne(
    { bookingId, userId: user._id },
    { $set: { lastReadAt: msg.createdAt } },
    { upsert: true }
  );

  // (Optional) could emit an event for notifications
  // bus.emit(EVENTS.MESSAGE_SENT, { bookingId, senderId: user._id, messageId: msg._id.toString() });

  return msg.toObject();
}

export async function markRead(user, { bookingId, at }) {
  await assertCanAccessRoom(user, bookingId);
  const when = at ? new Date(at) : new Date();
  await MessageRead.updateOne(
    { bookingId, userId: user._id },
    { $set: { lastReadAt: when } },
    { upsert: true }
  );
  return { ok: true, at: when.toISOString() };
}

export async function unreadCount(user, { bookingId }) {
  await assertCanAccessRoom(user, bookingId);
  const mr = await MessageRead.findOne({ bookingId, userId: user._id }).lean();
  const since = mr?.lastReadAt || new Date(0);
  const count = await Message.countDocuments({
    bookingId,
    createdAt: { $gt: since },
    senderId: { $ne: user._id },
  });
  return { count, since: since.toISOString() };
}
