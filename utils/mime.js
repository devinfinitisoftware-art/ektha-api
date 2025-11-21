const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/svg+xml", 
]);

const DOC_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
]);

export function isImage(mime) {
  return IMAGE_TYPES.has(mime);
}
export function isDoc(mime) {
  return DOC_TYPES.has(mime);
}

// combined allow-list
export function isAllowedMime(mime) {
  return isImage(mime) || isDoc(mime);
}
