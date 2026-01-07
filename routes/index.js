import { Router } from "express";
import authRoutes from "./v1/auth.routes.js";
import userRoutes from "./v1/users.routes.js";
import bookingRoutes from "./v1/bookings.routes.js";
import serviceRoutes from "./v1/services.routes.js";
import searchRoutes from "./v1/search.routes.js";
import availabilityRoutes from "./v1/availability.routes.js";
import reviewsRoutes from "./v1/reviews.routes.js";
import documentsRoutes from "./v1/documents.routes.js";
import publicCounselorsRoutes from "./v1/public.counselors.routes.js";
import counselorsSelfRoutes from "./v1/counselors.routes.js";
import adminCounselorsRoutes from "./v1/admin.counselors.routes.js";
import uploadsRoutes from "./v1/uploads.routes.js";
import googleCalendarRouter from "./v1/google.routes.js";
import notificationsRouter from "./v1/notifications.routes.js";
import paymentsRoutes from "./v1/payments.routes.js";
import ChatRoutes from "./v1/chat.routes.js";
import adminBlogsRoutes from "./v1/admin.blogs.routes.js";
import blogRoutes from "./v1/blogs.routes.js";
import adminNotificationRoutes from './v1/adminNotifications.routes.js'
import activityRoutes from './v1/activityRoutes.js'

const router = Router();
router.use("/v1/auth", authRoutes);
router.use("/v1/users", userRoutes);
router.use("/v1/bookings", bookingRoutes);
router.use("/v1/availability", availabilityRoutes);
router.use("/v1/services", serviceRoutes);
router.use("/v1/search", searchRoutes);
router.use("/v1", reviewsRoutes);
router.use("/v1", documentsRoutes);
router.use("/v1/public", publicCounselorsRoutes);
router.use("/v1/counselors", counselorsSelfRoutes);
router.use("/v1/admin/counselors", adminCounselorsRoutes);
router.use("/v1", uploadsRoutes);
router.use("/v1/google", googleCalendarRouter);
router.use("/v1/notifications", notificationsRouter);
router.use("/v1/payments", paymentsRoutes);
router.use("/v1/chat", ChatRoutes);
router.use("/v1/blogs", blogRoutes);
router.use("/v1/admin/blogs", adminBlogsRoutes);
router.use("/v1/admin/notifications", adminNotificationRoutes);
router.use("/v1/activity", activityRoutes);

export default router;
