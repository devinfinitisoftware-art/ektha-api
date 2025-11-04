import { wrap } from "./layout.js";

export function docSharedToCounselor({
  counselorName,
  studentName,
  title,
  url,
}) {
  const subject = "New document shared with you";
  const body = `
    <p>Hi ${counselorName || "Counselor"},</p>
    <p>${studentName || "The student"} shared a document with you${title ? `: <strong>${title}</strong>` : ""}.</p>
    <p><a href="${url}" target="_blank" rel="noopener">Open document</a></p>
  `;
  return { subject, html: wrap(subject, body) };
}

export function feedbackToStudent({
  studentName,
  counselorName,
  title,
  note,
  annotatedUrl,
}) {
  const subject = "New feedback on your document";
  const body = `
    <p>Hi ${studentName || "there"},</p>
    <p>${counselorName || "Your counselor"} added feedback${title ? ` on <strong>${title}</strong>` : ""}.</p>
    <blockquote>${note}</blockquote>
    ${annotatedUrl ? `<p>Annotated file: <a href="${annotatedUrl}" target="_blank" rel="noopener">View</a></p>` : ""}
  `;
  return { subject, html: wrap(subject, body) };
}
