import pino from "pino";

const level = process.env.NODE_ENV === "production" ? "info" : "debug";

export const logger = pino({
  level,
  base: {},
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level(label) {
      return { level: label.toUpperCase() };
    },
    bindings() {
      // drop pid/hostname to reduce noise
      return {};
    },
    log(object) {
      return object;
    },
  },
  // redact sensitive data commonly appearing in HTTP logs
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers[set-cookie]",
      "res.headers[set-cookie]",
      "req.body.password",
      "req.body.confirmPassword",
    ],
    censor: "[REDACTED]",
  },
});
