import { User } from "../models/User.js";

/** GET /v1/counselors/me/verification */
export async function getMyVerification(req, res) {
  if (req.user.role !== "counselor") return res.status(403).json({ error: "FORBIDDEN" });

  const me = await User.findById(req.user._id)
    .select({ role:1, firstName:1, lastName:1, "verification":1, degree:1, subjects:1, hourlyRate:1 })
    .lean();

  return res.json({ verification: me?.verification || { status: "pending", docs: [] }, profile: {
    degree: me?.degree, subjects: me?.subjects || [], hourlyRate: me?.hourlyRate || null
  }});
}

/** POST /v1/counselors/me/verification/docs */
export async function addVerificationDoc(req, res) {
  if (req.user.role !== "counselor") return res.status(403).json({ error: "FORBIDDEN" });
  const { kind, name, url } = req.body;

  // Avoid duplicates by URL
  const updated = await User.findOneAndUpdate(
    { _id: req.user._id, role: "counselor" },
    {
      $pull: { "verification.docs": { url } }, // replace if exists
    },
    { new: true }
  ).select({ verification:1 }).lean();

  const out = await User.findOneAndUpdate(
    { _id: req.user._id, role: "counselor" },
    {
      $push: { "verification.docs": { kind, name, url, status: "uploaded", uploadedAt: new Date() } },
      // stay or revert to pending on change
      $set: { "verification.status": "pending" },
    },
    { new: true }
  ).select({ verification:1 }).lean();

  return res.status(201).json({ verification: out.verification });
}

/** DELETE /v1/counselors/me/verification/docs */
export async function removeVerificationDoc(req, res) {
  if (req.user.role !== "counselor") return res.status(403).json({ error: "FORBIDDEN" });
  const { url } = req.body;

  const out = await User.findOneAndUpdate(
    { _id: req.user._id, role: "counselor" },
    { $pull: { "verification.docs": { url } } },
    { new: true }
  ).select({ verification:1 }).lean();

  return res.json({ verification: out.verification });
}

/** POST /v1/counselors/me/verification/submit */
export async function submitVerification(req, res) {
  if (req.user.role !== "counselor") return res.status(403).json({ error: "FORBIDDEN" });

  const me = await User.findById(req.user._id)
    .select({ role:1, degree:1, subjects:1, hourlyRate:1, "verification":1 })
    .lean();

  // Basic readiness checks
  const docs = me?.verification?.docs || [];
  const hasDoc = docs.length > 0;
  const hasBasics = !!me?.degree && Array.isArray(me?.subjects) && me.subjects.length > 0 && Number(me?.hourlyRate) > 0;

  if (!hasDoc)   return res.status(400).json({ error: "NEED_DOCS", message: "Upload at least one verification document." });
  if (!hasBasics) return res.status(400).json({ error: "NEED_PROFILE", message: "Complete degree, subjects and hourlyRate." });

  const out = await User.findOneAndUpdate(
    { _id: req.user._id, role: "counselor" },
    { $set: { "verification.status": "pending", "verification.reviewedAt": null, "verification.reason": null, "verification.reviewerId": null } },
    { new: true }
  ).select({ verification:1 }).lean();

  return res.json({ ok: true, verification: out.verification });
}
