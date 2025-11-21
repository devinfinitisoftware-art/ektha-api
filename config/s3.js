import { S3Client } from "@aws-sdk/client-s3";
import { env } from "./env.js"; // you already have env loader with zod

// small guard so devs get a clear error if missing
[
  "AWS_REGION",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "S3_BUCKET",
].forEach((k) => {
  if (!process.env[k]) {
    // don't crash prod if using roles; at least warn
    if (k !== "AWS_ACCESS_KEY_ID" && k !== "AWS_SECRET_ACCESS_KEY") {
      console.warn(`[S3] Missing ${k} in environment`);
    }
  }
});

export const s3 = new S3Client({
  region: process.env.AWS_REGION,
  // If running on EC2/ECS with IAM Role, you can omit credentials below.
  credentials:
    process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
      ? {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
        }
      : undefined,
});

export const S3_BUCKET = process.env.S3_BUCKET;
export const S3_DEFAULT_CACHE_CONTROL =
  process.env.S3_DEFAULT_CACHE_CONTROL || "private";
export const S3_PUT_EXPIRES = Number(process.env.S3_PUT_EXPIRES || 900);
export const S3_GET_EXPIRES = Number(process.env.S3_GET_EXPIRES || 900);
