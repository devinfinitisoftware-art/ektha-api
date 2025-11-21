import sharp from "sharp";

const MAX_W = Number(process.env.IMG_MAX_W || 2000);
const MAX_H = Number(process.env.IMG_MAX_H || 2000);
const JPEG_QUALITY = Number(process.env.IMG_JPEG_QUALITY || 80);
const WEBP_QUALITY = Number(process.env.IMG_WEBP_QUALITY || 80);
const PNG_COMPRESSION = Number(process.env.IMG_PNG_COMPRESSION || 9);

/**
 * Compress image buffer if mime is image/*.
 * Returns { buffer, contentType } (contentType may change e.g. to image/webp).
 * Non-images: return original.
 */
export async function compressIfImage(buffer, contentType) {
  if (!/^image\//i.test(contentType || "")) {
    return { buffer, contentType };
  }

  try {
    // ❌ OLD: sharp(buffer, { failOn: false })
    // ✅ NEW: let sharp use its default failOn behaviour (or explicitly 'warning')
    const img = sharp(buffer).rotate();
    const meta = await img.metadata();

    // Resize if needed
    if (meta.width && meta.height && (meta.width > MAX_W || meta.height > MAX_H)) {
      img.resize({
        width: MAX_W,
        height: MAX_H,
        fit: "inside",
        withoutEnlargement: true,
      });
    }

    // Prefer WebP for jpg/png; keep original for svg/gif if desired
    if (contentType === "image/jpeg" || contentType === "image/jpg") {
      const out = await img.webp({ quality: WEBP_QUALITY }).toBuffer();
      return { buffer: out, contentType: "image/webp" };
    }

    if (contentType === "image/png") {
      const out = await img.webp({ quality: WEBP_QUALITY }).toBuffer();
      return { buffer: out, contentType: "image/webp" };
    }

    if (contentType === "image/webp") {
      const out = await img.webp({ quality: WEBP_QUALITY }).toBuffer();
      return { buffer: out, contentType: "image/webp" };
    }

    if (contentType === "image/avif") {
      const out = await img.avif({ quality: 50 }).toBuffer();
      return { buffer: out, contentType: "image/avif" };
    }

    // Fallback: keep original but still apply lossless png compression if PNG
    if (contentType === "image/png") {
      const out = await img.png({ compressionLevel: PNG_COMPRESSION }).toBuffer();
      return { buffer: out, contentType: "image/png" };
    }

    // Otherwise return original (gif, svg, etc.)
    return { buffer, contentType };
  } catch (err) {
    // If sharp fails for any reason, don't break the upload flow
    console.error("compressIfImage error:", err?.message || err);
    return { buffer, contentType };
  }
}
