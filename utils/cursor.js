export function encodeCursor(doc) {
  if (!doc) return null;
  const payload = JSON.stringify({ t: doc.createdAt, id: doc._id });
  return Buffer.from(payload).toString("base64url");
}

export function decodeCursor(cur) {
  if (!cur) return null;
  try {
    const obj = JSON.parse(Buffer.from(cur, "base64url").toString());
    return { t: new Date(obj.t), id: obj.id };
  } catch {
    return null;
  }
}
