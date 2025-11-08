/* eslint-disable no-undef */
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import * as AuthService from "../services/auth.service.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefresh,
} from "../utils/jwt.js";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { sendMail, sendMailTemplate } from "../integrations/email/transporter.js";
import { logger } from "../utils/logger.js";

// Reusable helpers
const cookieBase = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/", // cookie available to all auth endpoints
};
const REFRESH_COOKIE = "rt";

// Centralize issuing & cookie
function issueAndSetTokens(res, userId, role) {
  const rotationId = crypto.randomUUID();
  const accessToken = signAccessToken(userId, role);
  const refreshToken = signRefreshToken(userId, rotationId);

  // 30 days (approx). If you prefer, parse env.JWT_REFRESH_TTL.
  const maxAge = 30 * 24 * 60 * 60 * 1000;
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieBase, maxAge });

  return { accessToken, refreshToken };
}


// full name added by talha in signup 

// ========== REGISTER / LOGIN ==========
export async function register(req, res) {
  const { fullName, email, password, role } = req.body;
  console.log(req.body);
  
  const out = await AuthService.register({ fullName, email, password, role });
  // Service returns user + tokens; ensure cookie set from the refresh it returns.
  if (out.refreshToken) {
    const maxAge = 30 * 24 * 60 * 60 * 1000;
    res.cookie(REFRESH_COOKIE, out.refreshToken, { ...cookieBase, maxAge });
  }
  // Send verification email in background (best-effort)
  try {
    const token = jwt.sign(
      { sub: out.user._id.toString(), typ: "verify" },
      env.JWT_ACCESS_SECRET,
      { expiresIn: "1d" }
    );
    const link = buildFrontendUrl(`/verify-email?token=${encodeURIComponent(token)}`);
    await sendMailTemplate({
      to: out.user.email,
      subject: "Verify your Ektaa email",
      template: "verify-email",
      variables: {
        productName: "Ektaa",
        link,
        year: new Date().getFullYear(),
        supportEmail: env.EMAIL_FROM,
      },
    });
  } catch (err) {
    // do not block registration on email failures
    logger.error({ err }, "Email send failed (register->verify)");
  }
  res.status(201).json({ user: out.user, accessToken: out.accessToken });
}

export async function login(req, res) {
  const { email, password } = req.body;
  const out = await AuthService.login({ email, password });
  if (out.refreshToken) {
    const maxAge = 30 * 24 * 60 * 60 * 1000;
    res.cookie(REFRESH_COOKIE, out.refreshToken, { ...cookieBase, maxAge });
  }
  res.json({ user: out.user, accessToken: out.accessToken });
}

// ========== REFRESH / LOGOUT ==========
export async function refresh(req, res, next) {
  try {
    const token =
      req.cookies?.[REFRESH_COOKIE] ||
      req.body?.refreshToken ||
      req.headers["x-refresh-token"];

    if (!token)
      return res
        .status(401)
        .json({ error: "UNAUTHORIZED", message: "Missing refresh token" });

    const payload = verifyRefresh(String(token));
    const user = await User.findById(payload.sub)
      .select("_id role status")
      .lean();
    if (!user || user.status !== "active") {
      return res
        .status(401)
        .json({ error: "UNAUTHORIZED", message: "Invalid user" });
    }

    const { accessToken } = issueAndSetTokens(
      res,
      user._id.toString(),
      user.role
    );
    res.json({ accessToken });
  } catch (err) {
    next({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Invalid refresh token",
    });
  }
}

export async function logout(_req, res) {
  res.clearCookie(REFRESH_COOKIE, { ...cookieBase });
  res.json({ ok: true });
}

// ========== PASSWORD RESET ==========
function buildFrontendUrl(path) {
  // Use your CORS_ORIGIN as base (frontend host)
  const base = (env.CORS_ORIGIN || "").split(",")[0].replace(/\/$/, "");
  return `${base}${path}`;
}

export async function forgotPassword(req, res) {
  const { email } = req.body;
  const emailLower = String(email).toLowerCase();
  const user = await User.findOne({ email: emailLower })
    .select("_id email verifiedAt role")
    .lean();

  // Always 200 to avoid user enumeration
  if (!user) return res.json({ ok: true });

  // short-lived token (15m) with type=reset
  const token = jwt.sign(
    { sub: user._id.toString(), typ: "reset" },
    env.JWT_ACCESS_SECRET,
    { expiresIn: "15m" }
  );
  const link = buildFrontendUrl(
    `/reset-password?token=${encodeURIComponent(token)}`
  );

  try {
    await sendMailTemplate({
      to: user.email,
      subject: "Reset your Ektaa password",
      template: "reset-password",
      variables: {
        productName: "Ektaa",
        link,
        year: new Date().getFullYear(),
        supportEmail: env.EMAIL_FROM,
      },
    });
  } catch (err) {
    logger.error({ err }, "Email send failed (forgotPassword)");
  }

  res.json({ ok: true });
}

export async function resetPassword(req, res) {
  const { token, newPassword, confirmPassword } = req.body;
  if (newPassword !== confirmPassword) {
    return res
      .status(400)
      .json({ error: "MISMATCH", message: "Passwords do not match" });
  }

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
  } catch {
    return res.status(400).json({ error: "INVALID_TOKEN" });
  }
  if (payload?.typ !== "reset")
    return res.status(400).json({ error: "INVALID_TOKEN" });

  const user = await User.findById(payload.sub).select("+passwordHash");
  if (!user) return res.status(404).json({ error: "NOT_FOUND" });

  // delegate hashing to service for reuse
  const updated = await AuthService.setUserPassword(user, newPassword);
  res.json({ ok: true, user: updated });
}

// ========== EMAIL VERIFICATION ==========
export async function resendVerification(req, res) {
  const { email } = req.body;
  const emailLower = String(email).toLowerCase();
  const user = await User.findOne({ email: emailLower })
    .select("_id email verifiedAt")
    .lean();
  if (!user) return res.json({ ok: true });
  if (user.verifiedAt) return res.json({ ok: true });

  const token = jwt.sign(
    { sub: user._id.toString(), typ: "verify" },
    env.JWT_ACCESS_SECRET,
    { expiresIn: "1d" }
  );
  const link = buildFrontendUrl(
    `/verify-email?token=${encodeURIComponent(token)}`
  );

  try {
    await sendMailTemplate({
      to: user.email,
      subject: "Verify your Ektaa email",
      template: "verify-email",
      variables: {
        productName: "Ektaa",
        link,
        year: new Date().getFullYear(),
        supportEmail: env.EMAIL_FROM,
      },
    });
  } catch (err) {
    logger.error({ err }, "Email send failed (resendVerification)");
  }

  res.json({ ok: true });
}

export async function verifyEmail(req, res) {
  const { token } = req.params;
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
  } catch {
    return res.status(400).json({ error: "INVALID_TOKEN" });
  }
  if (payload?.typ !== "verify")
    return res.status(400).json({ error: "INVALID_TOKEN" });

  await User.findByIdAndUpdate(
    payload.sub,
    { $set: { verifiedAt: new Date() } },
    { new: true }
  );
  // You can redirect to frontend success page if you prefer:
  res.json({ ok: true });
}
