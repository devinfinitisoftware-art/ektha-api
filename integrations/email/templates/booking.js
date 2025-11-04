import { wrap } from "./layout.js";

export function bookingConfirmedStudent({ studentName, counselorName, startISO, endISO, joinUrl }) {
  const title = "Your session is confirmed";
  const body = `
    <p>Hi ${studentName || "there"},</p>
    <p>Your session with <strong>${counselorName || "Counselor"}</strong> is confirmed.</p>
    <ul>
      <li><strong>Start:</strong> ${new Date(startISO).toUTCString()}</li>
      <li><strong>End:</strong> ${new Date(endISO).toUTCString()}</li>
    </ul>
    <p><a href="${joinUrl}" target="_blank" rel="noopener">Join Zoom Meeting</a></p>
  `;
  return { subject: title, html: wrap(title, body) };
}

export function bookingConfirmedCounselor({ counselorName, studentName, startISO, endISO, startUrl }) {
  const title = "New booking";
  const body = `
    <p>Hi ${counselorName || "Counselor"},</p>
    <p>You have a new booking with <strong>${studentName || "Student"}</strong>.</p>
    <ul>
      <li><strong>Start:</strong> ${new Date(startISO).toUTCString()}</li>
      <li><strong>End:</strong> ${new Date(endISO).toUTCString()}</li>
    </ul>
    <p><a href="${startUrl}" target="_blank" rel="noopener">Start Zoom Meeting</a></p>
  `;
  return { subject: title, html: wrap(title, body) };
}

export function bookingCanceled({ who, startISO, refundPercent }) {
  const title = "Session canceled";
  const body = `
    <p>Hello ${who || ""},</p>
    <p>Your session scheduled for <strong>${new Date(startISO).toUTCString()}</strong> has been canceled.</p>
    <p>Refund: <strong>${refundPercent}%</strong>${refundPercent > 0 ? " (processed as per policy)" : ""}.</p>
  `;
  return { subject: title, html: wrap(title, body) };
}

