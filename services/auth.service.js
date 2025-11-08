/* eslint-disable no-undef */
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { User } from "../models/User.js";
import { signAccessToken, signRefreshToken } from "../utils/jwt.js";

export async function register({ fullName, email, password, role }) {
  const emailLower = String(email).toLowerCase();

  const exists = await User.exists({ email: emailLower });
  if (exists) {
    const err = {
      status: 409,
      code: "EMAIL_IN_USE",
      message: "Email already registered",
    };
    throw err;
  }

  console.log(fullName, email);
  

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ email: emailLower, passwordHash, role, fullName });

  const rotationId = crypto.randomUUID();
  const accessToken = signAccessToken(user._id.toString(), user.role);
  const refreshToken = signRefreshToken(user._id.toString(), rotationId);

  return { user: user.toJSON(), accessToken, refreshToken };
}

export async function login({ email, password }) {
  const emailLower = String(email).toLowerCase();
  const user = await User.findOne({ email: emailLower })
    .select("+passwordHash")
    .exec();

  if (!user) {
    const err = {
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Email or password is incorrect",
    };
    throw err;
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    const err = {
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Email or password is incorrect",
    };
    throw err;
  }

  if (user.status && user.status !== "active") {
    const err = {
      status: 403,
      code: "USER_INACTIVE",
      message: "User is not active",
    };
    throw err;
  }

  const rotationId = crypto.randomUUID();
  const accessToken = signAccessToken(user._id.toString(), user.role);
  const refreshToken = signRefreshToken(user._id.toString(), rotationId);

  return { user: user.toJSON(), accessToken, refreshToken };
}

export async function setUserPassword(userDoc, newPassword) {
  userDoc.passwordHash = await bcrypt.hash(newPassword, 12);
  await userDoc.save();
  const { passwordHash, __v, ...rest } = userDoc.toObject();
  return rest;
}
