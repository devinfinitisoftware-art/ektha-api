import { Router } from "express";
import {
  getAllNotifications,
  getUnreadCountForAllUsers,
  markNotificationReadAdmin,
  markAllNotificationsReadAdmin,
} from "../../controllers/adminNotifications.controller.js";

const router = Router();

// Admin only routes
router.get("/all", getAllNotifications);
router.get("/unread-counts",  getUnreadCountForAllUsers);
router.patch("/:id/read", markNotificationReadAdmin);
router.patch("/read-all",  markAllNotificationsReadAdmin);

export default router;