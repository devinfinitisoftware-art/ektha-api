import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  getMyNotifications,
  markMyNotificationRead,
  markAllMyNotificationsRead,
} from "../../controllers/notifications.controller.js";

const router = Router();

// Get current user's notifications (student / counselor / admin)
router.get("/", requireAuth, getMyNotifications);

// Mark ONE notification as read
router.patch("/:id([0-9a-fA-F]{24})/read", requireAuth, markMyNotificationRead);

// Mark ALL notifications as read
router.patch("/read-all", requireAuth, markAllMyNotificationsRead);

export default router;
