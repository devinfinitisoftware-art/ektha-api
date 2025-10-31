import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/role.js';
import { validate } from '../../middleware/validate.js';
import { searchSlotsSchema, createBookingSchema, idParamSchema, listMyBookingsSchema } from '../../validations/bookings.validation.js';
import { searchSlots, create, myBookings, complete, cancel } from '../../controllers/bookings.controller.js';

const router = Router();

// Find open time slots in a date range
router.post('/availability/search', requireAuth, validate(searchSlotsSchema), searchSlots);

// Create booking (student only)
router.post('/', requireAuth, requireRole('student'), validate(createBookingSchema), create);

// My bookings (student/counselor)
router.get('/me', requireAuth, validate(listMyBookingsSchema), myBookings);

// Mark session complete (capture payment)
router.post('/:id/complete', requireAuth, validate(idParamSchema), complete);

// Cancel booking (refund policy inside)
router.post('/:id/cancel', requireAuth, validate(idParamSchema), cancel);

export default router;
