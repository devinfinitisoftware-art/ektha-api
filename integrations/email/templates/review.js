import { wrap } from "./layout.js";

export function reviewReceived({ counselorName, rating, comment }) {
  const title = "New review received";
  const body = `
    <p>Hi ${counselorName || "Counselor"},</p>
    <p>You received a new review: <strong>${rating}/5</strong></p>
    ${comment ? `<blockquote>${comment}</blockquote>` : ""}
  `;
  return { subject: title, html: wrap(title, body) };
}

