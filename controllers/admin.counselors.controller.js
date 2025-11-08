/* eslint-disable no-unused-vars */
import { User } from "../models/User.js";
import { buildPagination } from "../utils/paginate.js";

/** GET /v1/admin/counselors */
export async function adminListCounselors(req, res) {
  const { status, q, page, limit, sort } = req.query;
  const { skip, limit: l } = buildPagination({ page, limit });

  const filter = { role: "counselor", isDeleted: { $ne: true } };
  if (status) filter["verification.status"] = status;

  if (q) {
    const rx = new RegExp(q, "i");
    filter.$or = [
      { firstName: rx },
      { lastName: rx },
      { fullName: rx },
      { email: rx },
      { degree: rx },
      { subjects: rx },
    ];
  }

  const sortMap = {
    recent: { createdAt: -1 },
    rating_desc: { ratingAvg: -1, ratingCount: -1 },
    hr_asc: { hourlyRate: 1 },
    hr_desc: { hourlyRate: -1 },
  };

  const projection = {
    firstName: 1,
    lastName: 1,
    fullName: 1,
    email: 1,
    degree: 1,
    subjects: 1,
    hourlyRate: 1,
    ratingAvg: 1,
    ratingCount: 1,
    verification: 1,
    createdAt: 1,
  };

  const cursor = User.find(filter, projection, { lean: true })
    .collation({ locale: "en", strength: 2 })
    .skip(skip)
    .limit(l)
    .sort(sortMap[sort] || sortMap.recent);

  const [items, total] = await Promise.all([
    cursor.exec(),
    User.countDocuments(filter),
  ]);
  res.json({ items, total, page: Number(page) || 1, limit: l });
}

/** GET /v1/admin/counselors/:id */
export async function adminGetCounselor(req, res) {
  const { id } = req.params;
  const doc = await User.findOne(
    { _id: id, role: "counselor", isDeleted: { $ne: true } },
    {
      firstName: 1,
      lastName: 1,
      fullName: 1,
      email: 1,
      degree: 1,
      subjects: 1,
      hourlyRate: 1,
      bio: 1,
      ratingAvg: 1,
      ratingCount: 1,
      verification: 1,
      createdAt: 1,
    },
    { lean: true }
  );
  if (!doc) return res.status(404).json({ error: "NOT_FOUND" });
  res.json(doc);
}

/** PATCH /v1/admin/counselors/:id/verify */
export async function adminVerifyCounselor(req, res) {
  const { id } = req.params;
  const { action, reason } = req.body;

  const status = action === "approve" ? "approved" : "rejected";
  const out = await User.findOneAndUpdate(
    { _id: id, role: "counselor" },
    {
      $set: {
        "verification.status": status,
        "verification.reviewedAt": new Date(),
        "verification.reviewerId": req.user._id,
        ...(reason ? { "verification.reason": reason } : {}),
      },
    },
    { new: true }
  )
    .select({ verification: 1 })
    .lean();

  if (!out) return res.status(404).json({ error: "NOT_FOUND" });
  res.json({ ok: true, verification: out.verification });
}


// api added by talha for admin dashboard statistics 
/** GET /v1/admin/counselors/statistics */
export async function adminCounselorStatistics(req, res) {
  try {
    const match = { role: "counselor", isDeleted: { $ne: true } };

    const stats = await User.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$verification.status",
          count: { $sum: 1 },
        },
      },
    ]);

    const summary = {
      pending: 0,
      approved: 0,
      rejected: 0,
      invoiceApproved: 0, 
    };

    stats.forEach((s) => {
      if (s._id === "pending") summary.pending = s.count;
      if (s._id === "approved") summary.approved = s.count;
      if (s._id === "rejected") summary.rejected = s.count;
    });

    // if you have it 
    const invoiceApprovedCount = await User.countDocuments({
      role: "counselor",
      "verification.invoiceApproved": true,
    });
    summary.invoiceApproved = invoiceApprovedCount;

    res.json({
      ok: true,
      statistics: summary,
    });
  } catch (error) {
    res.status(500).json({ error: "INTERNAL_SERVER_ERROR" });
  }
}