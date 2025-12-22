import mongoose from "mongoose";
import path from "node:path";
import { Blog } from "../models/Blog.js";
import { pick } from "../utils/pick.js";
import { buildPagination } from "../utils/paginate.js";
import { buildKey, putBuffer, deleteObject } from "./storage.service.js";

function slugify(str = "") {
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function ensureUniqueSlug(baseSlug, existingId) {
  let slug = baseSlug;
  let i = 1;

  // Keep trying slug, slug-1, slug-2, ... until free
  // If updating, exclude current document
  while (true) {
    const query = { slug };
    if (existingId) query._id = { $ne: existingId };
    const exists = await Blog.exists(query);
    if (!exists) return slug;
    slug = `${baseSlug}-${i++}`;
  }
}

function estimateReadMinutes(content) {
  const words = String(content || "")
    .split(/\s+/)
    .filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 200)); // ~200 words/min
  return Math.min(minutes, 60);
}

function extractKeyFromUrl(url = "") {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.pathname.replace(/^\/+/, "") || null;
  } catch (_err) {
    return null;
  }
}

async function uploadHeroImage(file, userId) {
  if (!file) return null;
  const owner = userId ? String(userId) : "anon";
  const ext = path.extname(file.originalname || "").replace(".", "");
  const key = buildKey({
    kind: "blogs",
    userId: owner,
    filename: file.originalname,
    ext,
  });
  const out = await putBuffer({
    key,
    body: file.buffer,
    contentType: file.mimetype,
    metadata: {
      uploaded_by: owner,
      original: file.originalname || "",
    },
  });
  return out; // { key, url }
}

async function deleteHeroImage({ key, url } = {}) {
  const derivedKey = key || extractKeyFromUrl(url);
  if (!derivedKey) return;
  try {
    await deleteObject(derivedKey);
  } catch (err) {
    console.warn("[blogs] Failed to delete hero image", derivedKey, err?.message);
  }
}

/** Admin: create blog */
export async function createBlog({ authorId, payload, heroImageFile }) {
  const data = pick(payload, [
    "title",
    "slug",
    "excerpt",
    "content",
    "readMinutes",
    "category",
    "tags",
    "heroImageUrl",
    "heroImageAlt",
    "status",
    "publishedAt",
    "seoTitle",
    "seoDescription",
  ]);

  if (!data.title) {
    throw { status: 400, code: "TITLE_REQUIRED", message: "Title is required" };
  }
  if (!data.content) {
    throw {
      status: 400,
      code: "CONTENT_REQUIRED",
      message: "Content is required",
    };
  }

  if (heroImageFile) {
    const uploaded = await uploadHeroImage(heroImageFile, authorId);
    if (uploaded) {
      data.heroImageKey = uploaded.key;
      data.heroImageUrl = uploaded.url;
    }
  }

  const baseSlug = slugify(data.slug || data.title);
  data.slug = await ensureUniqueSlug(baseSlug);

  if (!data.readMinutes) {
    data.readMinutes = estimateReadMinutes(data.content);
  }

  if (!data.status) data.status = "draft";
  if (data.status === "published" && !data.publishedAt) {
    data.publishedAt = new Date();
  }

  data.authorId = authorId;

  const doc = await Blog.create(data);
  return doc.toObject();
}

/** Admin: update blog */
export async function updateBlog(id, payload, { heroImageFile, userId } = {}) {
  if (!mongoose.isValidObjectId(id)) {
    throw { status: 400, code: "BAD_ID", message: "Invalid blog id" };
  }

  const allowed = pick(payload, [
    "title",
    "slug",
    "excerpt",
    "content",
    "readMinutes",
    "category",
    "tags",
    "heroImageUrl",
    "heroImageAlt",
    "status",
    "publishedAt",
    "seoTitle",
    "seoDescription",
  ]);

  const existing = await Blog.findById(id);
  if (!existing) throw { status: 404, code: "NOT_FOUND" };

  let heroImageToDelete;
  if (heroImageFile) {
    const uploaded = await uploadHeroImage(
      heroImageFile,
      userId || existing.authorId
    );
    if (uploaded) {
      heroImageToDelete =
        existing.heroImageKey || extractKeyFromUrl(existing.heroImageUrl);
      allowed.heroImageKey = uploaded.key;
      allowed.heroImageUrl = uploaded.url;
    }
  } else if (payload.heroImageUrl !== undefined) {
    const removeImage =
      payload.heroImageUrl === null || payload.heroImageUrl === "";
    if (removeImage) {
      heroImageToDelete =
        existing.heroImageKey || extractKeyFromUrl(existing.heroImageUrl);
      allowed.heroImageKey = null;
      allowed.heroImageUrl = null;
    } else if (payload.heroImageUrl !== existing.heroImageUrl) {
      heroImageToDelete =
        existing.heroImageKey || extractKeyFromUrl(existing.heroImageUrl);
      // allow overriding URL manually; clear key since we can't safely delete new location
      allowed.heroImageKey = null;
    }
  }

  // Handle slug changes
  if (allowed.slug || allowed.title) {
    const baseSlug = slugify(
      allowed.slug || allowed.title || existing.title
    );
    allowed.slug = await ensureUniqueSlug(baseSlug, existing._id);
  }

  // Auto estimate read time if content changed and readMinutes not provided
  if (!allowed.readMinutes && allowed.content) {
    allowed.readMinutes = estimateReadMinutes(allowed.content);
  }

  // Status / publishedAt
  if (allowed.status === "published" && !allowed.publishedAt) {
    allowed.publishedAt = existing.publishedAt || new Date();
  }

  const doc = await Blog.findByIdAndUpdate(
    id,
    { $set: allowed },
    { new: true, lean: true }
  );
  if (heroImageToDelete) {
    await deleteHeroImage({ key: heroImageToDelete });
  }
  return doc;
}

/** Admin: delete blog */
export async function deleteBlog(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw { status: 400, code: "BAD_ID" };
  }
  const out = await Blog.findOneAndDelete({ _id: id }).lean();
  if (!out) throw { status: 404, code: "NOT_FOUND" };
  await deleteHeroImage({
    key: out.heroImageKey,
    url: out.heroImageUrl,
  });
  return { ok: true };
}

/** Public: list */
export async function listPublic(query) {
  const {
    page,
    limit,
    category,
    tag,
    q,
    sort = "new", // "new" | "old"
  } = query;

  const { skip, limit: l } = buildPagination({ page, limit });

  const filter = { status: "published" };
  if (category) filter.category = category;
  if (tag) filter.tags = tag;

  const projection = {
    title: 1,
    slug: 1,
    excerpt: 1,
    readMinutes: 1,
    heroImageUrl: 1,
    heroImageAlt: 1,
    category: 1,
    tags: 1,
    publishedAt: 1,
    createdAt: 1,
  };

  let cursor;
  if (q) {
    cursor = Blog.find(
      { ...filter, $text: { $search: q } },
      { ...projection, score: { $meta: "textScore" } }
    )
      .sort({ score: { $meta: "textScore" } })
      .skip(skip)
      .limit(l)
      .lean();
  } else {
    cursor = Blog.find(filter, projection)
      .sort({ publishedAt: sort === "old" ? 1 : -1 })
      .skip(skip)
      .limit(l)
      .lean();
  }

  const [items, total] = await Promise.all([
    cursor,
    Blog.countDocuments(q ? { ...filter, $text: { $search: q } } : filter),
  ]);

  return { items, total, page: Number(page) || 1, limit: l };
}

/** Public: detail */
export async function getPublic(slugOrId) {
  let doc = await Blog.findOne({
    slug: slugOrId,
    status: "published",
  }).lean();

  if (!doc && mongoose.isValidObjectId(slugOrId)) {
    doc = await Blog.findOne({
      _id: slugOrId,
      status: "published",
    }).lean();
  }

  if (!doc) throw { status: 404, code: "NOT_FOUND" };
  return doc;
}

/** Admin: list all (with filters) */
export async function listAdmin(query) {
  const {
    page,
    limit,
    status,
    category,
    tag,
    q,
    sort = "new", // new = latest first
  } = query;

  const { skip, limit: l } = buildPagination({ page, limit });

  const filter = {};
  if (status) filter.status = status;
  if (category) filter.category = category;
  if (tag) filter.tags = tag;

  let cursor;
  if (q) {
    cursor = Blog.find(
      { ...filter, $text: { $search: q } },
      { score: { $meta: "textScore" } }
    )
      .sort({ score: { $meta: "textScore" } })
      .skip(skip)
      .limit(l)
      .lean();
  } else {
    cursor = Blog.find(filter)
      .sort({ createdAt: sort === "old" ? 1 : -1 })
      .skip(skip)
      .limit(l)
      .lean();
  }

  const [items, total] = await Promise.all([
    cursor,
    Blog.countDocuments(q ? { ...filter, $text: { $search: q } } : filter),
  ]);

  return { items, total, page: Number(page) || 1, limit: l };
}
