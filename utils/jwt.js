import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const signAccessToken = (sub, role) =>
  jwt.sign({ sub, role }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_TTL,
  });

export const signRefreshToken = (sub, rotationId) =>
  jwt.sign({ sub, rotationId }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_TTL,
  });

export const verifyAccess = (t) => jwt.verify(t, env.JWT_ACCESS_SECRET);

// ⬇️ add this
export const verifyRefresh = (t) => jwt.verify(t, env.JWT_REFRESH_SECRET);
