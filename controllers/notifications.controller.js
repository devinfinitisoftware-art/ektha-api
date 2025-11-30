import {
  listUserNotificationsForUser,
  markNotificationRead,
  markAllNotificationsRead,
} from "../services/userNotifications.service.js";
import { UserNotification} from "../models/Notification.js";

/**
 * GET /api/v1/notifications
 * Query:
 *  - limit (optional, default 20)
 *  - before (optional, for cursor pagination)
 *  - read (optional: "true" | "false")
 */
export async function getMyNotifications(req, res) {
  const userId = req.user._id;
  const { limit, before, read } = req.query;

  const readFilter =
    typeof read === "string"
      ? read.toLowerCase() === "true"
        ? true
        : read.toLowerCase() === "false"
          ? false
          : undefined
      : undefined;

  const { items, nextCursor } = await listUserNotificationsForUser(userId, {
    limit: limit ? Number(limit) : 20,
    before,
    read: readFilter,
  });

  res.json({
    items,
    nextCursor,
  });
}

/**
 * PATCH /api/v1/notifications/:id/read
 * Marks a single notification as read (only if it belongs to the current user)
 */
export async function markMyNotificationRead(req, res) {
  const userId = req.user._id;
  const { id } = req.params;

  const notif = await markNotificationRead({ notificationId: id, userId });

  if (!notif) {
    return res.status(404).json({ error: "NOT_FOUND" });
  }

  res.json({ item: notif });
}

/**
 * PATCH /api/v1/notifications/read-all
 * Marks all notifications for the current user as read
 */
export async function markAllMyNotificationsRead(req, res) {
  const userId = req.user._id;

  await markAllNotificationsRead(userId);

  res.json({ ok: true });
}


/**
 * GET /api/v1/notifications/unread-count
 * Returns count of unread notifications for current user
 */
export async function getUnreadNotificationCount(req, res) {
  try {
    const userId = req.user._id;

    const unreadCount = await UserNotification.countDocuments({
      userId,
      read: false,
    });

    res.json({ unreadCount });
  } catch (error) {
    res.status(500).json({ error: "SERVER_ERROR" });
  }
}