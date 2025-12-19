import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  getMyNotifications,
  markMyNotificationRead,
  markAllMyNotificationsRead,
  getUnreadNotificationCount,
  sendContactEmail
} from "../../controllers/notifications.controller.js";

const router = Router();

// Get current user's notifications (student / counselor / admin)
router.get("/", requireAuth, getMyNotifications);

// Mark ONE notification as read
router.patch("/:id([0-9a-fA-F]{24})/read", requireAuth, markMyNotificationRead);

// Mark ALL notifications as read
router.patch("/read-all", requireAuth, markAllMyNotificationsRead);

// Get count of unread notifications
router.get("/unread-count", requireAuth, getUnreadNotificationCount);

// Send contact email
router.post("/contact", sendContactEmail);

export default router;
