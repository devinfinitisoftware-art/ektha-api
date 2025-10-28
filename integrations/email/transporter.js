import nodemailer from "nodemailer";
import { env } from "../../config/env.js";
import { logger } from "../../utils/logger.js";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";

const fromMatch = (env.EMAIL_FROM || "").match(/<\s*([^>]+)\s*>/);
const inferredUser = fromMatch ? fromMatch[1] : env.EMAIL_FROM;
const smtpUser = env.SMTP_USER || process.env.SMTP_USER || process.env.EMAIL_USER || inferredUser;
const rawPass = env.SMTP_PASS || process.env.SMTP_PASS || process.env.EMAIL_PASSWORD;
const smtpPass = rawPass ? String(rawPass).replace(/\s+/g, "") : rawPass;

let host = env.SMTP_HOST;
let port = env.SMTP_PORT;
let secure = env.SMTP_SECURE;
if (/gmail\.com|googlemail\.com$/i.test(String(smtpUser || "")) && (host === "localhost" || host === "127.0.0.1")) {
  host = "smtp.gmail.com";
  port = 465;
  secure = true;
}

export const transporter = nodemailer.createTransport({
  host,
  port,
  secure,
  auth: smtpUser && smtpPass ? { user: smtpUser, pass: smtpPass } : undefined,
});

async function sendWithFallback(mail) {
  try {
    const info = await transporter.sendMail(mail);
    return info;
  } catch (err) {
    // In development, fallback to Ethereal for easy testing
    if (process.env.NODE_ENV !== "production") {
      try {
        const testAccount = await nodemailer.createTestAccount();
        const testTransport = nodemailer.createTransport({
          host: "smtp.ethereal.email",
          port: 587,
          secure: false,
          auth: { user: testAccount.user, pass: testAccount.pass },
        });
        const info = await testTransport.sendMail(mail);
        const url = nodemailer.getTestMessageUrl(info);
        if (url) logger.info({ url }, "Email preview (ethereal)");
        return info;
      } catch (e) {
        logger.error({ err: e }, "Ethereal fallback failed");
      }
    }
    throw err;
  }
}

export async function sendMail({ to, subject, html }) {
  return sendWithFallback({ from: env.EMAIL_FROM, to, subject, html });
}

// --- Basic file-based templating ({{var}} placeholders) ---
const __dirname = dirname(fileURLToPath(import.meta.url));
const templatesDir = join(__dirname, "templates");

async function renderTemplate(name, variables = {}) {
  const file = join(templatesDir, `${name}.html`);
  const source = await readFile(file, "utf8");
  return source.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, key) => {
    const val = variables[key];
    return val == null ? "" : String(val);
  });
}

export async function sendMailTemplate({ to, subject, template, variables }) {
  const html = await renderTemplate(template, variables);
  return sendWithFallback({ from: env.EMAIL_FROM, to, subject, html });
}
