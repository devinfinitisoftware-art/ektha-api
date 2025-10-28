import { Service } from "../models/Service.js";
import { User } from "../models/User.js";

export async function searchAll({
  q,
  category,
  location,
  minRating,
  page = 1,
  limit = 10,
}) {
  const filterService = { isActive: true, status: "approved" };
  if (category) filterService.category = category;
  if (location) filterService.location = location;
  if (minRating != null) filterService.ratingAvg = { $gte: Number(minRating) };

  const projService = {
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

  const svcQuery = q
    ? Service.find(
        { ...filterService, $text: { $search: q } },
        { ...projService, score: { $meta: "textScore" } }
      ).sort({ score: { $meta: "textScore" } })
    : Service.find(filterService, projService).sort({ createdAt: -1 });

  const [services, servicesTotal] = await Promise.all([
    svcQuery.lean().skip(skip).limit(limit).exec(),
    Service.countDocuments(
      q ? { ...filterService, $text: { $search: q } } : filterService
    ),
  ]);

  // Counselors search (name text index; plus subjects/degree simple filter)
  const filterCounselor = { role: "counselor", status: "active" };
  const projCounselor = {
    firstName: 1,
    lastName: 1,
    bio: 1,
    "address.city": 1,
    "address.state": 1,
    subjects: 1,
    hourlyRate: 1,
    ratingAvg: 1,
    ratingCount: 1,
  };

  // If q present use $text on base user name fields (+ optional regex fallback on bio/subjects)
  let counselorQuery;
  if (q) {
    const or = [{ $text: { $search: q } }];
    counselorQuery = User.find(filterCounselor, {
      ...projCounselor,
      score: { $meta: "textScore" },
    })
      .where("$or")
      .equals(or)
      .sort({ score: { $meta: "textScore" } });
  } else {
    counselorQuery = User.find(filterCounselor, projCounselor).sort({
      createdAt: -1,
    });
  }

  const [counselors, counselorsTotal] = await Promise.all([
    counselorQuery.lean().skip(skip).limit(limit).exec(),
    User.countDocuments(filterCounselor),
  ]);

  return {
    services: { items: services, total: servicesTotal, page, limit },
    counselors: { items: counselors, total: counselorsTotal, page, limit },
  };
}
