import { describe, it, expect, vi, beforeEach } from "vitest";
vi.mock("../services/bookings.service.js", () => ({
  createBooking: vi.fn(),
  listMyBookings: vi.fn(),
  completeBooking: vi.fn(),
  cancelBooking: vi.fn(),
}));

// Mock Booking model and meet service before importing controller
vi.mock("../models/Booking.js", () => {
  return {
    Booking: {
      findById: vi.fn(),
      findByIdAndUpdate: vi.fn(),
    },
  };
});

vi.mock("../services/meet.service.js", () => {
  return {
    createMeetEvent: vi.fn(),
  };
});

const { Booking } = await import("../models/Booking.js");
const { createMeetEvent } = await import("../services/meet.service.js");
const { recreateGoogleMeet } = await import("../controllers/bookings.controller.js");

function makeRes() {
  const res = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

describe("POST /bookings/:id/meet/recreate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns join URL and writes meeting fields", async () => {
    const id = "65f0c1f2e6fabc1234567890";
    const bookingDoc = {
      _id: id,
      start: new Date("2025-11-10T10:00:00Z"),
      end: new Date("2025-11-10T11:00:00Z"),
      timezone: "UTC",
      counselorId: "u1",
      studentId: "u2",
      toObject() { return { _id: id }; },
    };

    Booking.findById.mockResolvedValue(bookingDoc);
    createMeetEvent.mockResolvedValue({
      id: "evt_123",
      join_url: "https://meet.google.com/abc-defg-hij",
      organizer: "organizer@example.com",
    });

    const req = { params: { id }, user: { _id: "u1", role: "counselor" } };
    const res = makeRes();

    await recreateGoogleMeet(req, res);

    expect(res.json).toHaveBeenCalled();
    const payload = res.json.mock.calls[0][0];
    expect(payload.ok).toBe(true);
    expect(payload.meeting.join_url).toContain("https://meet.google.com/");

    expect(Booking.findByIdAndUpdate).toHaveBeenCalled();
    const [, update] = Booking.findByIdAndUpdate.mock.calls[0];
    expect(update.$set.meetingProvider).toBe("google_meet");
    expect(update.$set.meetingJoinUrl).toContain("https://meet.google.com/");
  });

  it("uses noop placeholder when Google not configured", async () => {
    const id = "65f0c1f2e6fabc1234567891";
    const bookingDoc = {
      _id: id,
      start: new Date("2025-11-10T10:00:00Z"),
      end: new Date("2025-11-10T11:00:00Z"),
      timezone: "UTC",
      counselorId: "u3",
      studentId: "u4",
      toObject() { return { _id: id }; },
    };

    Booking.findById.mockResolvedValue(bookingDoc);
    createMeetEvent.mockResolvedValue({
      id: `noop-${id}`,
      join_url: `https://meet.google.com/lookup/ektaa-noop-${id}`,
      noop: true,
      reason: "GOOGLE_MEET_NOT_CONFIGURED",
    });

    const req = { params: { id }, user: { _id: "u3", role: "counselor" } };
    const res = makeRes();

    await recreateGoogleMeet(req, res);

    expect(res.json).toHaveBeenCalled();
    const payload = res.json.mock.calls[0][0];
    expect(payload.ok).toBe(true);
    expect(payload.meeting.noop).toBe(true);
    expect(Booking.findByIdAndUpdate).toHaveBeenCalled();
    const [, update] = Booking.findByIdAndUpdate.mock.calls[0];
    expect(update.$set.meetingJoinUrl).toContain("lookup/ektaa-noop-");
  });
});