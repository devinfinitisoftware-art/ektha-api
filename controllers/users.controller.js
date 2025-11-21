/* eslint-disable no-unused-vars */
import bcrypt from "bcryptjs";
import { User, Student, Counselor } from "../models/User.js";
import { pick } from "../utils/pick.js";
import { buildPagination } from "../utils/paginate.js";

// S3 helpers for avatar upload
import path from "node:path";
import { buildKey, putBuffer } from "../services/storage.service.js";



// ---------- ME ----------
export async function getMe(req, res) {
  const doc = await User.findById(req.user._id).lean();
  res.json(doc);
}

export async function updatePersonal(req, res) {
  const allowed = [
    "firstName",
    "lastName",
    "phone",
    "backupEmail",
    "twoFactorEnabled",
    "address",
  ];
  const $set = pick(req.body, allowed);
  const doc = await User.findByIdAndUpdate(
    req.user._id,
    { $set },
    { new: true, lean: true }
  );
  res.json(doc);
}

export async function updateAvatar(req, res) {
  const file = req.file;
  if (!file) return res.status(400).json({ error: "NO_FILE" });

  const userId = req.user._id.toString();
  const ext = path.extname(file.originalname || "").replace(".", "");
  const key = buildKey({ kind: "avatars", userId, filename: file.originalname, ext });

  // upload buffer to S3
  const out = await putBuffer({
    key,
    body: file.buffer,
    contentType: file.mimetype,
    metadata: { uploaded_by: userId, original: file.originalname || "" },
  });

  // persist key + url on user
  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: { avatarKey: key, avatarUrl: out.url } },
    { new: true, lean: true }
  );

  res.status(201).json({
    ok: true,
    avatarKey: key,
    avatarUrl: out.url,
    user: updated,
  });
}

// ----- Student sections -----
export async function updateStudentAcademic(req, res) {
  if (req.user.role !== "student")
    return res.status(403).json({ error: "FORBIDDEN" });
  const toSet = {};
  if (req.body.academic) Object.assign(toSet, { academic: req.body.academic });
  const doc = await Student.findByIdAndUpdate(
    req.user._id,
    { $set: toSet },
    { new: true, lean: true }
  );
  res.json(doc);
}

export async function updateStudentProfile(req, res) {
  if (req.user.role !== "student")
    return res.status(403).json({ error: "FORBIDDEN" });
  const $set = {};
  ["personal", "awards", "volunteerWork", "clubsActivities"].forEach((k) => {
    if (k in req.body) $set[k] = req.body[k];
  });
  const doc = await Student.findByIdAndUpdate(
    req.user._id,
    { $set },
    { new: true, lean: true }
  );
  res.json(doc);
}

// ----- Payment method -----
export async function updatePaymentMethod(req, res) {
  const pm = {
    provider: req.body.provider || "stripe",
    externalId: req.body.externalId,
    isDefault: req.body.isDefault ?? true,
  };
  // Make new default & unset others
  const user = await User.findById(req.user._id);
  if (!user) return res.status(404).json({ error: "NOT_FOUND" });
  user.paymentMethods = [{ ...pm, isDefault: true }];
  const saved = await user.save();
  res.json(saved.toJSON());
}

// ----- Password -----
export async function changePassword(req, res) {
  const { currentPassword, newPassword, confirmPassword } = req.body;
  if (newPassword !== confirmPassword)
    return res
      .status(400)
      .json({ error: "MISMATCH", message: "Passwords do not match" });

  const user = await User.findById(req.user._id).select("+passwordHash");
  if (!user) return res.status(404).json({ error: "NOT_FOUND" });

  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok)
    return res
      .status(401)
      .json({ error: "UNAUTHORIZED", message: "Wrong current password" });

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  await user.save();
  res.json({ ok: true });
}

// ----- Counselor profile -----
export async function updateCounselor(req, res) {
  if (req.user.role !== "counselor")
    return res.status(403).json({ error: "FORBIDDEN" });
  const allowed = [
    "bio",
    "degree",
    "subjects",
    "hourlyRate",
    "topPlacedColleges",
    "certificationsAwards",
    "specializedServices",
  ];
  const $set = pick(req.body, allowed);
  const doc = await Counselor.findByIdAndUpdate(
    req.user._id,
    { $set },
    { new: true, lean: true }
  );
  res.json(doc);
}

// (Optional) Counselor doc uploads: add later with multer
// export async function uploadCounselorDocs(req, res) { ... }

// ---------- ADMIN ----------
export async function adminListUsers(req, res) {
  const { role, q, page, limit, sort } = req.query;
  const { skip, limit: l } = buildPagination({ page, limit });

  const filter = {};
  if (role) filter.role = role;
  if (q) filter.$text = { $search: q };

  const projection = { passwordHash: 0 };
  const cursor = User.find(filter, projection, { lean: true })
    .collation({ locale: "en", strength: 2 })
    .skip(skip)
    .limit(l);

  if (sort) cursor.sort(sort);
  else cursor.sort({ createdAt: -1 });

  const [items, total] = await Promise.all([
    cursor.exec(),
    User.countDocuments(filter),
  ]);
  res.json({ items, total, page: Number(page) || 1, limit: l });
}

// api made by talha for admin statistics for all users
export async function adminUserStatistics(req, res) {
  try {
    const baseFilter = { isDeleted: { $ne: true } };

    const [allUsers, counselors, students, activeUsers] = await Promise.all([
      User.countDocuments(baseFilter),
      User.countDocuments({ ...baseFilter, role: "counselor" }),
      User.countDocuments({ ...baseFilter, role: "student" }),
      User.countDocuments({ ...baseFilter, status: "active" }),
    ]);

    res.json({
      ok: true,
      statistics: {
        allUsers,
        totalCounselors: counselors,
        totalStudents: students,
        activeUsers,
      },
    });
  } catch (err) {
    res.status(500).json({ error: "INTERNAL_SERVER_ERROR" });
  }
}
