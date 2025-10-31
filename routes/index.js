import { Router } from "express";
import authRoutes from "./v1/auth.routes.js";
import userRoutes from "./v1/users.routes.js";
import bookingRoutes from './v1/bookings.routes.js';
import serviceRoutes from './v1/services.routes.js';
import searchRoutes from './v1/search.routes.js';
import availabilityRoutes from './v1/availability.routes.js';

const router = Router();
router.use("/v1/auth", authRoutes);
router.use("/v1/users", userRoutes);
router.use('/v1/bookings', bookingRoutes);
router.use('/v1/availability', availabilityRoutes);
router.use('/v1/services', serviceRoutes);
router.use('/v1/search', searchRoutes);

export default router;
