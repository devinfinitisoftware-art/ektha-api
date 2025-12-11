import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().default(8080),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  MONGO_URI: z.string(),
  MONGO_DB: z.string().default("ektaa"),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default("15m"),
  JWT_REFRESH_SECRET: z.string().min(48),
  JWT_REFRESH_TTL: z.string().default("30d"),
  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_SECURE: z.coerce.boolean().default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().default("Ektaa <no-reply@example.com>"),

  // --- Stripe ---
  STRIPE_SECRET_KEY: z.string().min(1),
  PLATFORM_FEE_PERCENT: z.coerce.number().default(5),
  COUNSELOR_COMMISSION_PERCENT: z.coerce.number().default(20),
  // --- Google Meet via Calendar API ---
  GOOGLE_SA_EMAIL: z.string().optional(),
  GOOGLE_SA_PRIVATE_KEY: z.string().optional(),
  GOOGLE_WORKSPACE_IMPERSONATE: z.string().optional(),

  // --- OAuth client for per-counselor calendars ---
  GOOGLE_OAUTH_CLIENT_ID: z.string().optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional(),
  GOOGLE_OAUTH_REDIRECT_URI: z.string().optional(),
});

export const env = schema.parse(process.env);
