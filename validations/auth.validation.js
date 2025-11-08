import { z } from "zod";

// === Auth core ===
export const registerSchema = z.object({
  body: z.object({
    fullName: z.string().min(1),
    email: z.string().email(),
    password: z.string().min(8),
    // Only students/counselors self-register; admins are created by ops
    role: z.enum(["student", "counselor"]).default("student"),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(8),
  }),
});

export const refreshSchema = z.object({
  body: z.object({
    refreshToken: z.string().optional(), 
  }),
});

export const forgotSchema = z.object({
  body: z.object({
    email: z.string().email(),
  }),
});

export const resetSchema = z.object({
  body: z.object({
    token: z.string(),
    newPassword: z.string().min(8),
    confirmPassword: z.string().min(8),
  }),
});

export const resendVerifySchema = z.object({
  body: z.object({
    email: z.string().email(),
  }),
});

export const verifySchema = z.object({
  params: z.object({
    token: z.string(),
  }),
});
