import express from 'express';
import { getRecentBookingsActivity, getRecentStudentsActivity } from '../../controllers/activityController.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/role.js';

const router = express.Router();

router.get('/recent-students', requireAuth, requireRole('admin'), getRecentStudentsActivity);
router.get('/recent-bookings', requireAuth, requireRole('admin'), getRecentBookingsActivity);

export default router;