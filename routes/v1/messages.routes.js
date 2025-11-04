import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import {
  idParamSchema,
  listQuerySchema,
  sendMessageSchema,
  readAckSchema,
} from "../../validations/messages.validation.js";
// (optional) add a light limiter
import { messageLimiter } from "../../middleware/rateLimit.js";

import {
  getMessages,
  postMessage,
  postReadAck,
  getUnreadCount,
} from "../../controllers/messages.controller.js";

const router = Router();

// Room per booking
router.get(
  "/bookings/:bookingId/messages",
  requireAuth,
  validate(idParamSchema),
  validate(listQuerySchema),
  getMessages
);

router.post(
  "/bookings/:bookingId/messages",
  requireAuth,
  messageLimiter, // optional
  validate(sendMessageSchema),
  postMessage
);

router.post(
  "/bookings/:bookingId/messages/read",
  requireAuth,
  validate(readAckSchema),
  postReadAck
);

router.get(
  "/bookings/:bookingId/messages/unread-count",
  requireAuth,
  validate(idParamSchema),
  getUnreadCount
);

export default router;
