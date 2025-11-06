import mongoose from "mongoose";
import { Service } from "../models/Service.js";
import { User } from "../models/User.js";
import { pick } from "../utils/pick.js";

/**
 * Helper to check if a counselor is verified/approved by admin.
 * We auto-approve services created/updated by approved counselors.
 */
async function isCounselorApproved(counselorId) {
  const c = await User.findById(counselorId)
    .select({ role: 1, "verification.status": 1, address: 1 })
    .lean();
  if (!c || c.role !== "counselor") {
    throw { status: 403, code: "FORBIDDEN", message: "Not a counselor" };
  }
  return { approved: c?.verification?.status === "approved", counselor: c };
}

/** Build a simple 'Country/State/City' display string from user's address */
function deriveLocationFromAddress(addr) {
  if (!addr) return undefined;
  const parts = [addr.country, addr.state, addr.city].filter(Boolean);
  return parts.length ? parts.join("/") : undefined;
}

export async function createService(counselorId, payload) {
  const { approved, counselor } = await isCounselorApproved(counselorId);

  // Respect payload, but default location to counselor address if absent
  const derivedLocation = deriveLocationFromAddress(counselor?.address);

  const data = {
    ...pick(payload, [
      "title",
      "category",
      "description",
      "basePrice",
      "durationMin",
      "location",
    ]),
    location:
      payload?.location && payload.location.trim()
        ? payload.location.trim()
        : derivedLocation,
    counselorId,
    // Auto-approve & activate if counselor is verified; otherwise pending/inactive
    isActive: approved ? true : false,
    status: approved ? "approved" : "pending",
  };

  // Basic sanitation
  if (typeof data.basePrice === "string") data.basePrice = Number(data.basePrice);
  if (typeof data.durationMin === "string")
    data.durationMin = Number(data.durationMin);

  const doc = await Service.create(data);
  return doc.toObject();
}

export async function updateServiceOwned(counselorId, id, payload) {
  if (!mongoose.isValidObjectId(id)) throw { status: 400, code: "BAD_ID" };

  // Allow counselor to control visibility of their listing.
  // If counselor is approved, status stays "approved" and isActive may be toggled by them.
  // If counselor is NOT approved, force pending/inactive regardless of the incoming payload.
  const { approved } = await isCounselorApproved(counselorId);

  const allowed = pick(payload, [
    "title",
    "category",
    "description",
    "basePrice",
    "durationMin",
    "location",
    "isActive", // allow toggling visibility from dashboard
  ]);

  // Sanitize numeric inputs
  if (allowed.basePrice != null) allowed.basePrice = Number(allowed.basePrice);
  if (allowed.durationMin != null)
    allowed.durationMin = Number(allowed.durationMin);

  // Apply auto-moderation policy based on counselor verification
  if (approved) {
    // Counselor is verified → services are always "approved".
    allowed.status = "approved";
    // If isActive not provided, leave it unchanged; if provided and truthy/falsy, respect it.
    // No change needed here beyond passing through "isActive" from payload.
  } else {
    // Counselor not verified → force pending/inactive on updates
    allowed.status = "pending";
    allowed.isActive = false;
  }

  const doc = await Service.findOneAndUpdate(
    { _id: id, counselorId },
    { $set: allowed },
    { new: true, lean: true }
  );
  if (!doc) throw { status: 404, code: "NOT_FOUND" };
  return doc;
}

export async function removeServiceOwned(counselorId, id) {
  if (!mongoose.isValidObjectId(id)) throw { status: 400, code: "BAD_ID" };
  const out = await Service.findOneAndDelete({ _id: id, counselorId }).lean();
  if (!out) throw { status: 404, code: "NOT_FOUND" };
  return { ok: true };
}

export async function listMine(counselorId, { page = 1, limit = 20 }) {
  const p = Math.max(1, Number(page) || 1);
  const l = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (p - 1) * l;

  const [items, total] = await Promise.all([
    Service.find({ counselorId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(l)
      .lean(),
    Service.countDocuments({ counselorId }),
  ]);

  return { items, total, page: p, limit: l };
}

export async function listPublic(query) {
  const {
    q,
    category,
    counselorId,
    minRating,
    minPrice,
    maxPrice,
    location,
    sort = "new",
    page = 1,
    limit = 20,
  } = query;

  const p = Math.max(1, Number(page) || 1);
  const l = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (p - 1) * l;

  const filter = { isActive: true, status: "approved" };
  if (category) filter.category = category;
  if (counselorId) filter.counselorId = counselorId;
  if (location) filter.location = location;
  if (minRating != null) filter.ratingAvg = { $gte: Number(minRating) };
  if (minPrice != null || maxPrice != null) {
    filter.basePrice = {};
    if (minPrice != null) filter.basePrice.$gte = Number(minPrice);
    if (maxPrice != null) filter.basePrice.$lte = Number(maxPrice);
  }

  const projection = {
    title: 1,
    category: 1,
    basePrice: 1,
    durationMin: 1,
    ratingAvg: 1,
    ratingCount: 1,
    counselorId: 1,
    location: 1,
    createdAt: 1,
  };

  // Choose query & sort strategy
  let cursor;
  if (q) {
    cursor = Service.find(
      { ...filter, $text: { $search: q } },
      { ...projection, score: { $meta: "textScore" } }
    )
      .lean()
      .skip(skip)
      .limit(l)
      .sort({ score: { $meta: "textScore" } }); // text score priority when searching
  } else {
    cursor = Service.find(filter, projection).lean().skip(skip).limit(l);
    if (sort === "price") cursor.sort({ basePrice: 1 });
    else if (sort === "-price") cursor.sort({ basePrice: -1 });
    else if (sort === "rating") cursor.sort({ ratingAvg: 1 });
    else if (sort === "-rating") cursor.sort({ ratingAvg: -1 });
    else if (sort === "-new") cursor.sort({ createdAt: 1 }); // older first (kept for backward compat)
    else cursor.sort({ createdAt: -1 }); // default 'new' first
  }

  const [items, total] = await Promise.all([
    cursor.exec(),
    Service.countDocuments(q ? { ...filter, $text: { $search: q } } : filter),
  ]);

  return { items, total, page: p, limit: l };
}

export async function getPublicById(id) {
  if (!mongoose.isValidObjectId(id)) throw { status: 400, code: "BAD_ID" };
  const doc = await Service.findOne({
    _id: id,
    isActive: true,
    status: "approved",
  }).lean();
  if (!doc) throw { status: 404, code: "NOT_FOUND" };
  return doc;
}

// Admin moderation (kept for backwards-compat / emergency ops)
export async function approveService(
  id,
  { isActive = true, status = "approved" }
) {
  if (!mongoose.isValidObjectId(id)) throw { status: 400, code: "BAD_ID" };
  const doc = await Service.findByIdAndUpdate(
    id,
    { $set: { isActive, status } },
    { new: true, lean: true }
  );
  if (!doc) throw { status: 404, code: "NOT_FOUND" };
  return doc;
}
