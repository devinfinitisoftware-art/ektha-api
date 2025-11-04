// Normalize common Google Drive link shapes and extract fileId if present
export function normalizeDriveUrl(input) {
  if (!input) return { url: input, fileId: null, source: "other" };
  try {
    const u = new URL(input);
    if (u.hostname.includes("drive.google.com")) {
      // Patterns:
      // /file/d/<id>/view, /open?id=<id>, /uc?id=<id>
      let id = null;
      const parts = u.pathname.split("/").filter(Boolean);
      const fileIdx = parts.findIndex((p) => p === "file");
      if (fileIdx >= 0 && parts[fileIdx + 1] === "d") {
        id = parts[fileIdx + 2] || null;
      }
      if (!id) id = u.searchParams.get("id");
      if (id) {
        const canonical = `https://drive.google.com/file/d/${id}/view?usp=sharing`;
        return { url: canonical, fileId: id, source: "drive" };
      }
    }
    return { url: input, fileId: null, source: "other" };
  } catch {
    return { url: input, fileId: null, source: "other" };
  }
}
