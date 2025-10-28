import * as Services from "../services/services.service.js";

// Public
export async function listPublic(req, res) {
  const out = await Services.listPublic(req.query);
  res.json(out);
}
export async function getPublic(req, res) {
  const out = await Services.getPublicById(req.params.id);
  res.json(out);
}

// Counselor
export async function create(req, res) {
  if (req.user.role !== "counselor")
    return res.status(403).json({ error: "FORBIDDEN" });
  const out = await Services.createService(req.user._id, req.body);
  res.status(201).json(out);
}
export async function update(req, res) {
  if (req.user.role !== "counselor" && req.user.role !== "admin")
    return res.status(403).json({ error: "FORBIDDEN" });
  const out = await Services.updateServiceOwned(
    req.user.role === "admin"
      ? req.body.counselorId || req.user._id
      : req.user._id,
    req.params.id,
    req.body
  );
  res.json(out);
}
export async function remove(req, res) {
  if (req.user.role !== "counselor" && req.user.role !== "admin")
    return res.status(403).json({ error: "FORBIDDEN" });
  const out = await Services.removeServiceOwned(
    req.user.role === "admin"
      ? req.body.counselorId || req.user._id
      : req.user._id,
    req.params.id
  );
  res.json(out);
}
export async function listMine(req, res) {
  if (req.user.role !== "counselor")
    return res.status(403).json({ error: "FORBIDDEN" });
  const out = await Services.listMine(req.user._id, req.query);
  res.json(out);
}

// Admin
export async function approve(req, res) {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "FORBIDDEN" });
  const out = await Services.approveService(req.params.id, req.body);
  res.json(out);
}
