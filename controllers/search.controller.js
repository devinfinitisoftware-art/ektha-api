import { searchAll } from "../services/search.service.js";

export async function search(req, res) {
  const out = await searchAll(req.query);
  res.json(out);
}
