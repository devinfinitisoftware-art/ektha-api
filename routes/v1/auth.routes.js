import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import {
  authLimiter,
  passwordLimiter,
  verifyLimiter,
} from "../../middleware/rateLimit.js";
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  forgotSchema,
  resetSchema,
  resendVerifySchema,
  verifySchema,
} from "../../validations/auth.validation.js";

import {
  register,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  resendVerification,
  verifyEmail,
} from "../../controllers/auth.controller.js";

const router = Router();

// Auth
router.post("/register", authLimiter, validate(registerSchema), register);
router.post("/login", authLimiter, validate(loginSchema), login);
router.post("/refresh", authLimiter, validate(refreshSchema), refresh);
router.post("/logout", authLimiter, logout);

// Password
router.post(
  "/password/forgot",
  passwordLimiter,
  validate(forgotSchema),
  forgotPassword
);
router.post(
  "/password/reset",
  passwordLimiter,
  validate(resetSchema),
  resetPassword
);

// Email verify
router.post(
  "/verify/resend",
  verifyLimiter,
  validate(resendVerifySchema),
  resendVerification
);
router.get(
  "/verify/:token",
  verifyLimiter,
  validate(verifySchema),
  verifyEmail
);

export default router;
