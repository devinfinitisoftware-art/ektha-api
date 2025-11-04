import rateLimit from "express-rate-limit";

export const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
export const passwordLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });
export const verifyLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });
export const messageLimiter = rateLimit({
  windowMs: 10 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});
