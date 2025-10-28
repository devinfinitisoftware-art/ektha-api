import mongoose from "mongoose";
import { Service } from "../models/Service.js";
import { pick } from "../utils/pick.js";

export async function createService(counselorId, payload) {
  const data = {
    ...pick(payload, [
      "title",
      "category",
      "description",
      "basePrice",
      "durationMin",
      "location",
    ]),
    counselorId,
    isActive: false,
    status: "pending",
  };
  const doc = await Service.create(data);
  return doc.toObject();
}

export async function updateServiceOwned(counselorId, id, payload) {
  if (!mongoose.isValidObjectId(id)) throw { status: 400, code: "BAD_ID" };
  const allowed = pick(payload, [
    "title",
    "category",
    "description",
    "basePrice",
    "durationMin",
    "location",
  ]);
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
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Service.find({ counselorId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Service.countDocuments({ counselorId }),
  ]);
  return { items, total, page, limit };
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

  const proj = {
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
  const skip = (page - 1) * limit;

  let cursor;
  if (q) {
    cursor = Service.find(
      { ...filter, $text: { $search: q } },
      { ...proj, score: { $meta: "textScore" } }
    )
      .lean()
      .skip(skip)
      .limit(limit);

    // text score has priority when q is present
    cursor = cursor.sort({ score: { $meta: "textScore" } });
  } else {
    cursor = Service.find(filter, proj).lean().skip(skip).limit(limit);
    // secondary sort
    if (sort === "price") cursor.sort({ basePrice: 1 });
    else if (sort === "-price") cursor.sort({ basePrice: -1 });
    else if (sort === "rating") cursor.sort({ ratingAvg: 1 });
    else if (sort === "-rating") cursor.sort({ ratingAvg: -1 });
    else if (sort === "-new")
      cursor.sort({ createdAt: 1 }); // older first
    else cursor.sort({ createdAt: -1 }); // 'new'
  }

  const [items, total] = await Promise.all([
    cursor.exec(),
    Service.countDocuments(q ? { ...filter, $text: { $search: q } } : filter),
  ]);
  return { items, total, page, limit };
}

export async function getPublicById(id) {
  const doc = await Service.findOne({
    _id: id,
    isActive: true,
    status: "approved",
  }).lean();
  if (!doc) throw { status: 404, code: "NOT_FOUND" };
  return doc;
}

// Admin moderation
export async function approveService(
  id,
  { isActive = true, status = "approved" }
) {
  const doc = await Service.findByIdAndUpdate(
    id,
    { $set: { isActive, status } },
    { new: true, lean: true }
  );
  if (!doc) throw { status: 404, code: "NOT_FOUND" };
  return doc;
}
