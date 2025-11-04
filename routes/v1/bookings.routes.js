import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/role.js';
import { validate } from '../../middleware/validate.js';
import { searchSlotsSchema, createBookingSchema, idParamSchema, listMyBookingsSchema } from '../../validations/bookings.validation.js';
import { searchSlots, create, myBookings, complete, cancel, getById } from '../../controllers/bookings.controller.js';
import { recreateMeeting } from '../../controllers/bookings.zoom.controller.js';


const router = Router();

// Find open time slots in a date range
router.post('/availability/search', requireAuth, validate(searchSlotsSchema), searchSlots);

// Create booking (student only)
router.post('/', requireAuth, requireRole('student'), validate(createBookingSchema), create);

// My bookings (student/counselor)
router.get('/me', requireAuth, validate(listMyBookingsSchema), myBookings);

// Mark session complete (capture payment)
router.post('/:id([0-9a-fA-F]{24})/complete', requireAuth, validate(idParamSchema), complete);

// Cancel booking (refund policy inside)
router.post('/:id([0-9a-fA-F]{24})/cancel', requireAuth, validate(idParamSchema), cancel);

router.post('/:id([0-9a-fA-F]{24})/zoom/recreate', requireAuth, requireRole('counselor', 'admin'), validate(idParamSchema), recreateMeeting);
// Get booking by id
router.get('/:id([0-9a-fA-F]{24})', requireAuth, validate(idParamSchema), getById);

export default router;
