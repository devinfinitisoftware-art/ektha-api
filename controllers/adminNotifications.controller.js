import {
  getAllNotificationsForAdmin,
  getUnreadCountForAllUsersForAdmin,
  markNotificationReadForAdmin,
  markAllNotificationsReadForAdmin,
} from "../services/adminNotifications.service.js";

/**
 * GET /api/v1/admin/notifications/all
 * Admin can see ALL notifications from ALL users
 * Query params: limit, before, read, userId (optional filter), type (optional filter)
 */
export async function getAllNotifications(req, res) {
  try {
    const { limit, before, read, userId, type } = req.query;
    
    const readFilter = read === "true" ? true : (read === "false" ? false : undefined);
    
    const { items, nextCursor } = await getAllNotificationsForAdmin({
      limit: limit ? Number(limit) : 50,
      before,
      read: readFilter,
      userId,
      type
    });

    res.json({
      items,
      nextCursor,
      total: items.length
    });
  } catch (error) {
    console.error("Admin get all notifications error:", error);
    res.status(500).json({ error: "SERVER_ERROR" });
  }
}

/**
 * GET /api/v1/admin/notifications/unread-counts
 * Returns count of unread notifications for all users (summary)
 */
export async function getUnreadCountForAllUsers(req, res) {
  try {
    const unreadCounts = await getUnreadCountForAllUsersForAdmin();
    res.json(unreadCounts);
  } catch (error) {
    console.error("Admin get unread counts error:", error);
    res.status(500).json({ error: "SERVER_ERROR" });
  }
}

/**
 * PATCH /api/v1/admin/notifications/:id/read
 * Admin can mark ANY notification as read
 */
export async function markNotificationReadAdmin(req, res) {
  try {
    const { id } = req.params;
    const notif = await markNotificationReadForAdmin(id);
    
    if (!notif) {
      return res.status(404).json({ error: "NOTIFICATION_NOT_FOUND" });
    }
    
    res.json({ 
      success: true, 
      message: "Notification marked as read",
      notification: notif 
    });
  } catch (error) {
    console.error("Admin mark notification read error:", error);
    res.status(500).json({ error: "SERVER_ERROR" });
  }
}

/**
 * PATCH /api/v1/admin/notifications/read-all
 * Admin can mark ALL notifications as read (for all users)
 */
export async function markAllNotificationsReadAdmin(req, res) {
  try {
    await markAllNotificationsReadForAdmin();
    res.json({ 
      success: true, 
      message: "All notifications marked as read" 
    });
  } catch (error) {
    console.error("Admin mark all notifications read error:", error);
    res.status(500).json({ error: "SERVER_ERROR" });
  }
}
