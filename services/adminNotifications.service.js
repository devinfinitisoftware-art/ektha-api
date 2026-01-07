import { UserNotification } from "../models/Notification.js";



/**
 * Get ALL notifications from ALL users (for admin)
 */
export async function getAllNotificationsForAdmin({
  limit = 50,
  before,
  read,
  userId,
  type
} = {}) {
  try {
    const query = {};
    
    if (before) {
      query._id = { $lt: before };
    }
    
    if (typeof read === "boolean") {
      query.read = read;
    }
    
    if (userId) {
      query.userId = userId;
    }
    
    if (type) {
      query.type = type;
    }
    
    const items = await UserNotification.find(query)
      .populate("userId", "name email role avatarUrl") // Populate user info
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .lean();
    
    const nextCursor = items.length === Number(limit) ? items[items.length - 1]._id : null;
    
    return { items, nextCursor };
  } catch (error) {
    console.error("Error getting all notifications for admin:", error);
    throw error;
  }
}

/**
 * Get unread notification counts for all users
 */
export async function getUnreadCountForAllUsersForAdmin() {
  try {
    // Get total unread count
    const totalUnread = await UserNotification.countDocuments({ read: false });
    
    // Get unread count by user
    const unreadByUser = await UserNotification.aggregate([
      { $match: { read: false } },
      {
        $group: {
          _id: "$userId",
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 } // Top 10 users with most unread notifications
    ]);
    
    // Get unread count by notification type
    const unreadByType = await UserNotification.aggregate([
      { $match: { read: false } },
      {
        $group: {
          _id: "$type",
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);
    
    return {
      totalUnread,
      unreadByUser,
      unreadByType,
      timestamp: new Date()
    };
  } catch (error) {
    console.error("Error getting unread counts:", error);
    throw error;
  }
}

/**
 * Admin can mark ANY notification as read
 */
export async function markNotificationReadForAdmin(notificationId) {
  try {
    const notif = await UserNotification.findByIdAndUpdate(
      notificationId,
      { 
        $set: { 
          read: true, 
          readAt: new Date(),
          readByAdmin: true 
        } 
      },
      { new: true }
    ).populate("userId", "name email role");
    
    return notif;
  } catch (error) {
    console.error("Error marking notification as read (admin):", error);
    throw error;
  }
}

/**
 * Admin can mark ALL notifications as read
 */
export async function markAllNotificationsReadForAdmin() {
  try {
    const result = await UserNotification.updateMany(
      { read: false },
      { 
        $set: { 
          read: true, 
          readAt: new Date(),
          readByAdmin: true 
        } 
      }
    );
    
    return {
      modifiedCount: result.modifiedCount,
      timestamp: new Date()
    };
  } catch (error) {
    console.error("Error marking all notifications as read (admin):", error);
    throw error;
  }
}

/**
 * Get notifications for a specific user (admin view)
 */
export async function getUserNotificationsForAdmin(userId, { limit = 50, before, read } = {}) {
  try {
    const query = { userId };
    
    if (before) {
      query._id = { $lt: before };
    }
    
    if (typeof read === "boolean") {
      query.read = read;
    }
    
    const items = await UserNotification.find(query)
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .lean();
    
    const nextCursor = items.length === Number(limit) ? items[items.length - 1]._id : null;
    
    return { items, nextCursor };
  } catch (error) {
    console.error("Error getting user notifications for admin:", error);
    throw error;
  }
}