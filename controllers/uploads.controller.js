import path from "node:path";
import {
  buildKey,
  putBuffer,
  presignPut,
  presignGet,
  deleteObject,
} from "../services/storage.service.js";

/**
 * POST /v1/uploads/single
 * Form-Data: file=<binary>, kind?=images|docs
 */
export async function uploadSingleController(req, res) {
  const file = req.file;
  if (!file) return res.status(400).json({ error: "NO_FILE" });

  const kind = (req.body.kind || "").toLowerCase().includes("doc")
    ? "docs"
    : "images";
  const userId = req.user?._id?.toString() || "anon";
  const ext = path.extname(file.originalname || "").replace(".", "");
  const key = buildKey({ kind, userId, filename: file.originalname, ext });

  const out = await putBuffer({
    key,
    body: file.buffer,
    contentType: file.mimetype,
    metadata: {
      uploaded_by: userId,
      original: file.originalname || "",
    },
  });

  res.status(201).json({
    ok: true,
    key: out.key,
    url: out.url, // if you have CDN base configured
    contentType: file.mimetype,
    size: file.size,
  });
}

/**
 * POST /v1/uploads/multi
 * Form-Data: files[] (up to 5), kind?
 */
export async function uploadMultiController(req, res) {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ error: "NO_FILES" });

  const kind = (req.body.kind || "").toLowerCase().includes("doc")
    ? "docs"
    : "images";
  const userId = req.user?._id?.toString() || "anon";

  const results = [];
  for (const f of files) {
    const ext = path.extname(f.originalname || "").replace(".", "");
    const key = buildKey({ kind, userId, filename: f.originalname, ext });
    const out = await putBuffer({
      key,
      body: f.buffer,
      contentType: f.mimetype,
      metadata: { uploaded_by: userId, original: f.originalname || "" },
    });
    results.push({
      key: out.key,
      url: out.url,
      contentType: f.mimetype,
      size: f.size,
    });
  }
  res.status(201).json({ ok: true, items: results });
}

/**
 * POST /v1/uploads/presign/put
 * body: { key?:string, contentType:string, kind?:'images'|'docs' }
 * If key not provided, we generate one. Client uses URL with PUT to upload directly.
 */
export async function presignPutController(req, res) {
  const { key: providedKey, contentType, kind = "images" } = req.body || {};
  if (!contentType)
    return res.status(400).json({ error: "CONTENT_TYPE_REQUIRED" });

  const userId = req.user?._id?.toString() || "anon";
  const key = providedKey || buildKey({ kind, userId, filename: "", ext: "" });

  const signed = await presignPut({ key, contentType });
  res.json({ ok: true, ...signed });
}

/**
 * POST /v1/uploads/presign/get
 * body: { key:string, downloadName?:string }
 */
export async function presignGetController(req, res) {
  const { key, downloadName } = req.body || {};
  if (!key) return res.status(400).json({ error: "KEY_REQUIRED" });

  const signed = await presignGet({ key, downloadName });
  res.json({ ok: true, ...signed });
}

/**
 * DELETE /v1/uploads
 * body: { key:string }
 */
export async function deleteController(req, res) {
  const { key } = req.body || {};
  if (!key) return res.status(400).json({ error: "KEY_REQUIRED" });

  await deleteObject(key);
  res.json({ ok: true });
}
