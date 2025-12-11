import mongoose from "mongoose";
const { Schema } = mongoose;

const BookingSchema = new Schema(
  {
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
      required: true,
    },
    counselorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
      required: true,
    },
    serviceId: {
      type: Schema.Types.ObjectId,
      ref: "Service",
      index: true,
      // required: true,  // optional now
    },

    start: { type: Date, index: true, required: true },
    end: { type: Date, required: true },
    timezone: { type: String, default: "UTC" },

    status: {
      type: String,
      enum: ["pending", "confirmed", "completed", "canceled"],
      default: "pending",
      index: true,
    },

    zoomJoinUrl: String,
    zoomStartUrl: String,

    paymentId: {
      type: Schema.Types.ObjectId,
      ref: "Payment",
      index: true,
      required: true,
    },

    meetingProvider: {
      type: String,
      enum: ["google_meet", "none"],
      default: "none",
      index: true,
    },
    meetingJoinUrl: { type: String },
    meetingEventId: { type: String },
    calendarOrganizerEmail: { type: String },
  },
  { timestamps: true, versionKey: false }
);

//  Overlap checks + listing by counselor & status (pending/confirmed)
BookingSchema.index({ counselorId: 1, status: 1, start: 1, end: 1 });

//  Student's booking history with status filter (pending, confirmed, etc.)
BookingSchema.index({ studentId: 1, status: 1, start: 1 });

// Global status/time queries (for admin dashboards / cron jobs)
BookingSchema.index({ status: 1, start: 1 });

// Fast "pending requests" list on counselor dashboard
BookingSchema.index({ counselorId: 1, status: 1, createdAt: -1 });

export const Booking = mongoose.model("Booking", BookingSchema);
