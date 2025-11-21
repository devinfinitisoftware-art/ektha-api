import { PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { s3, S3_BUCKET, S3_DEFAULT_CACHE_CONTROL, S3_PUT_EXPIRES, S3_GET_EXPIRES } from "../config/s3.js";
import { nanoid } from "../utils/id.js";

/**
 * Build namespaced object key:
 *   kind/userId/YYYY/MM/DD/random.ext
 */
export function buildKey({ kind = "misc", userId = "anon", filename = "", ext = "" }) {
  const d = new Date();
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const base = nanoid(16);
  const safeExt = ext || (filename.includes(".") ? filename.slice(filename.lastIndexOf(".") + 1) : "");
  const pretty = filename ? filename.replace(/[^\w.\-]+/g, "_").toLowerCase() : "";
  return `${kind}/${userId}/${yyyy}/${mm}/${dd}/${base}${safeExt ? "." + safeExt : pretty ? "-" + pretty : ""}`;
}

export async function putBuffer({ key, body, contentType, cacheControl = S3_DEFAULT_CACHE_CONTROL, metadata = {} }) {
  const cmd = new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    Body: body,
    ContentType: contentType,
    CacheControl: cacheControl,
    Metadata: metadata,
    // Server-side encryption is recommended
    ServerSideEncryption: "AES256",
  });
  await s3.send(cmd);
  return { key, url: publicUrl(key) };
}

export async function deleteObject(key) {
  const cmd = new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: key });
  await s3.send(cmd);
  return { ok: true };
}

export async function presignPut({ key, contentType, expires = S3_PUT_EXPIRES }) {
  // Using PutObjectCommand presign for browser direct uploads
  const cmd = new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    ContentType: contentType,
    CacheControl: S3_DEFAULT_CACHE_CONTROL,
    ServerSideEncryption: "AES256",
  });
  const url = await getSignedUrl(s3, cmd, { expiresIn: expires });
  return { key, url, expiresIn: expires };
}

export async function presignGet({ key, expires = S3_GET_EXPIRES, downloadName }) {
  // build GET presigned url manually via @aws-sdk/s3-request-presigner
  // Using a hack: S3 GET presign uses GetObjectCommand; require import:
  const { GetObjectCommand } = await import("@aws-sdk/client-s3");
  const params = {
    Bucket: S3_BUCKET,
    Key: key,
    ResponseContentDisposition: downloadName ? `attachment; filename="${downloadName}"` : undefined,
  };
  const cmd = new GetObjectCommand(params);
  const url = await getSignedUrl(s3, cmd, { expiresIn: expires });
  return { key, url, expiresIn: expires };
}

export function publicUrl(key) {
 
  // Default S3 URL (not recommended for public; keep bucket private normally)
  return `https://${S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
}
