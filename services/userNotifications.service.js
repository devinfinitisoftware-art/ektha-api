import { UserNotification } from "../models/Notification.js";

export async function createUserNotification({
  userId,
  type,
  title,
  message,
  data = {},
}) {
  return UserNotification.create({
    userId,
    type,
    title,
    message,
    data,
  });
}

export async function notifyUsers(userIds, { type, title, message, data = {} }) {
  if (!userIds || !userIds.length) return;

  const docs = userIds.map((id) => ({
    userId: id,
    type,
    title,
    message,
    data,
  }));

  await UserNotification.insertMany(docs);
}

export async function listUserNotifications(userId, { limit = 20, before } = {}) {
  const query = { userId };

  if (before) {
    query._id = { $lt: before };
  }

  const items = await UserNotification.find(query)
    .sort({ _id: -1 })
    .limit(Number(limit))
    .lean();

  const nextCursor =
    items.length === Number(limit) ? items[items.length - 1]._id : null;

  return { items, nextCursor };
}

export async function markNotificationRead({ notificationId, userId }) {
  const notif = await UserNotification.findOneAndUpdate(
    { _id: notificationId, userId },
    { $set: { read: true, readAt: new Date() } },
    { new: true }
  ).lean();

  return notif;
}

export async function markAllNotificationsRead(userId) {
  await UserNotification.updateMany(
    { userId, read: false },
    { $set: { read: true, readAt: new Date() } }
  );
}


export async function listUserNotificationsForUser(
  userId,
  { limit = 20, before, read } = {}
) {
  const query = { userId };

  if (before) {
    query._id = { $lt: before }; // simple cursor pagination
  }

  if (typeof read === "boolean") {
    query.read = read;
  }

  const items = await UserNotification.find(query)
    .sort({ _id: -1 })
    .limit(Number(limit))
    .lean();

  const nextCursor =
    items.length === Number(limit) ? items[items.length - 1]._id : null;

  return { items, nextCursor };
}