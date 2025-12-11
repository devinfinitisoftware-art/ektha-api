import { Payment } from "../models/Payment.js";

export async function listMyPayments(req, res) {
  const role = req.query.role || req.user.role;
  const filter =
    role === "counselor"
      ? { counselorId: req.user._id }
      : { studentId: req.user._id };

  const items = await Payment.find(filter)
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  res.json({ items });
}

export async function adminListPayments(req, res) {
  const { status } = req.query;
  const filter = {};
  if (status) filter.status = status;

  const items = await Payment.find(filter)
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  res.json({ items });
}

export async function adminGetPayment(req, res) {
  const doc = await Payment.findById(req.params.id).lean();
  if (!doc) return res.status(404).json({ error: "NOT_FOUND" });
  res.json(doc);
}
