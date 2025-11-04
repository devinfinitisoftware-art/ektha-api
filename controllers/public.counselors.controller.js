// import { User } from "../models/User.js";
// import { Service } from "../models/Service.js";
// import { buildPagination } from "../utils/paginate.js";

// /**
//  * GET /v1/public/counselors
//  * Public list with filters + sort + pagination
//  */
// export async function publicListCounselors(req, res) {
//   const {
//     q,
//     ratingMin,
//     hrMin,
//     hrMax,
//     subject,
//     country,
//     state,
//     city,
//     page,
//     limit,
//     sort,
//   } = req.query;

//   const { skip, limit: l } = buildPagination({ page, limit });

//   // Base filter
//   const filter = {
//     role: "counselor",
//     // if you store flags, these won't error even if absent
//     isBlocked: { $ne: true },
//     isDeleted: { $ne: true },
//   };

//   if (typeof ratingMin !== "undefined") {
//     filter.ratingAvg = { $gte: Number(ratingMin) };
//   }
//   if (typeof hrMin !== "undefined" || typeof hrMax !== "undefined") {
//     filter.hourlyRate = {};
//     if (typeof hrMin !== "undefined") filter.hourlyRate.$gte = Number(hrMin);
//     if (typeof hrMax !== "undefined") filter.hourlyRate.$lte = Number(hrMax);
//   }
//   if (subject) {
//     // subjects: ["STEM","Applications"] etc.
//     filter.subjects = { $elemMatch: { $regex: subject, $options: "i" } };
//   }
//   if (country) filter["location.country"] = new RegExp(country, "i");
//   if (state) filter["location.state"] = new RegExp(state, "i");
//   if (city) filter["location.city"] = new RegExp(city, "i");

//   if (q) {
//     // Use regex OR across common text fields (works even without a text index)
//     const rx = new RegExp(q, "i");
//     filter.$or = [
//       { firstName: rx },
//       { lastName: rx },
//       { fullName: rx },
//       { bio: rx },
//       { about: rx },
//       { subjects: { $elemMatch: rx } },
//     ];
//   }

//   const projection = {
//     // public fields (adjust to your schema)
//     firstName: 1,
//     lastName: 1,
//     fullName: 1,
//     avatarUrl: 1,
//     bio: 1,
//     subjects: 1,
//     hourlyRate: 1,
//     ratingAvg: 1,
//     ratingCount: 1,
//     location: 1,
//     createdAt: 1,
//   };

//   const sortMap = {
//     rating_desc: { ratingAvg: -1, ratingCount: -1, createdAt: -1 },
//     price_asc: { hourlyRate: 1, ratingAvg: -1 },
//     price_desc: { hourlyRate: -1, ratingAvg: -1 },
//     recent: { createdAt: -1 },
//   };

//   const cursor = User.find(filter, projection, { lean: true })
//     .collation({ locale: "en", strength: 2 })
//     .skip(skip)
//     .limit(l)
//     .sort(sortMap[sort] || sortMap.rating_desc);

//   const [items, total] = await Promise.all([
//     cursor.exec(),
//     User.countDocuments(filter),
//   ]);

//   res.json({ items, total, page: Number(page) || 1, limit: l });
// }

// /**
//  * GET /v1/public/counselors/:id
//  * Public single profile + top services (active/approved)
//  */
// export async function publicGetCounselor(req, res) {
//   const { id } = req.params;

//   const projection = {
//     firstName: 1,
//     lastName: 1,
//     fullName: 1,
//     avatarUrl: 1,
//     bio: 1,
//     subjects: 1,
//     hourlyRate: 1,
//     ratingAvg: 1,
//     ratingCount: 1,
//     location: 1,
//     experienceYears: 1,
//     topPlacements: 1,
//     certifications: 1,
//   };

//   const counselor = await User.findOne(
//     {
//       _id: id,
//       role: "counselor",
//       isBlocked: { $ne: true },
//       isDeleted: { $ne: true },
//     },
//     projection,
//     { lean: true }
//   );

//   if (!counselor) return res.status(404).json({ error: "NOT_FOUND" });

//   // Show their public services
//   const services = await Service.find(
//     { counselorId: id, isActive: true, isApproved: { $ne: false } },
//     {
//       title: 1,
//       category: 1,
//       description: 1,
//       basePrice: 1,
//       durationMin: 1,
//       ratingAvg: 1,
//       ratingCount: 1,
//       isActive: 1,
//     },
//     { lean: true }
//   )
//     .sort({ ratingAvg: -1, ratingCount: -1, basePrice: 1 })
//     .limit(10)
//     .exec();

//   res.json({ counselor, services });
// }


import { User } from "../models/User.js";
import { Service } from "../models/Service.js";
import { buildPagination } from "../utils/paginate.js"; // ensure path/file name matches!

/**
 * GET /v1/public/counselors
 * Public list with filters + sort + pagination
 */
export async function publicListCounselors(req, res) {
  const {
    q,
    ratingMin,
    hrMin,
    hrMax,
    subject,
    country,
    state,
    city,
    page,
    limit,
    sort,
  } = req.query;

  const { skip, limit: l } = buildPagination({ page, limit });

  // Base filter
  const filter = {
    role: "counselor",
    isBlocked: { $ne: true },
    isDeleted: { $ne: true },
  };

  if (ratingMin !== undefined) {
    filter.ratingAvg = { $gte: Number(ratingMin) };
  }

  if (hrMin !== undefined || hrMax !== undefined) {
    const min = hrMin !== undefined ? Number(hrMin) : undefined;
    const max = hrMax !== undefined ? Number(hrMax) : undefined;
    if (min !== undefined || max !== undefined) {
      filter.hourlyRate = {};
      if (min !== undefined) filter.hourlyRate.$gte = min;
      if (max !== undefined) filter.hourlyRate.$lte = max;
    }
  }

  // SUBJECTS: array of strings → use regex directly (NO $elemMatch)
  if (subject) {
    const rxSubj = new RegExp(subject, "i");
    filter.subjects = rxSubj;
  }

  if (country) filter["location.country"] = new RegExp(country, "i");
  if (state)   filter["location.state"]   = new RegExp(state, "i");
  if (city)    filter["location.city"]    = new RegExp(city, "i");

  // Text-ish OR (NO $elemMatch here either)
  if (q) {
    const rx = new RegExp(q, "i");
    filter.$or = [
      { firstName: rx },
      { lastName: rx },
      { fullName: rx },
      { bio: rx },
      { about: rx },
      { subjects: rx }, // <-- array of strings supports direct regex
    ];
  }

  const projection = {
    firstName: 1,
    lastName: 1,
    fullName: 1,
    avatarUrl: 1,
    bio: 1,
    subjects: 1,
    hourlyRate: 1,
    ratingAvg: 1,
    ratingCount: 1,
    location: 1,
    createdAt: 1,
  };

  const sortMap = {
    rating_desc: { ratingAvg: -1, ratingCount: -1, createdAt: -1 },
    price_asc:   { hourlyRate: 1,  ratingAvg: -1 },
    price_desc:  { hourlyRate: -1, ratingAvg: -1 },
    recent:      { createdAt: -1 },
  };

  const cursor = User.find(filter, projection, { lean: true })
    .collation({ locale: "en", strength: 2 })
    .skip(skip)
    .limit(l)
    .sort(sortMap[sort] || sortMap.rating_desc);

  const [items, total] = await Promise.all([
    cursor.exec(),
    User.countDocuments(filter),
  ]);

  res.json({ items, total, page: Number(page) || 1, limit: l });
}

/**
 * GET /v1/public/counselors/:id
 * Public single profile + top services (active/approved)
 */
export async function publicGetCounselor(req, res) {
  const { id } = req.params;

  const projection = {
    firstName: 1,
    lastName: 1,
    fullName: 1,
    avatarUrl: 1,
    bio: 1,
    subjects: 1,
    hourlyRate: 1,
    ratingAvg: 1,
    ratingCount: 1,
    location: 1,
    experienceYears: 1,
    topPlacements: 1,
    certifications: 1,
  };

  const counselor = await User.findOne(
    { _id: id, role: "counselor", isBlocked: { $ne: true }, isDeleted: { $ne: true } },
    projection,
    { lean: true }
  );

  if (!counselor) return res.status(404).json({ error: "NOT_FOUND" });

  const services = await Service.find(
    { counselorId: id, isActive: true, isApproved: { $ne: false } },
    {
      title: 1, category: 1, description: 1,
      basePrice: 1, durationMin: 1,
      ratingAvg: 1, ratingCount: 1, isActive: 1,
    },
    { lean: true }
  )
    .sort({ ratingAvg: -1, ratingCount: -1, basePrice: 1 })
    .limit(10)
    .exec();

  res.json({ counselor, services });
}
