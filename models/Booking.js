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

    payment: {
      provider: { type: String, enum: ["stripe", "paypal"], default: "stripe" },
      providerRef: String, // paymentIntent id
      amount: Number, // cents
      currency: { type: String, default: "usd" },
      applicationFee: Number, // cents (25%)
      counselorPayoutAmount: Number, // cents
      status: {
        type: String,
        enum: ["requires_capture", "succeeded", "refunded", "failed"],
        default: "requires_capture",
      },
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

// Helpful indexes for overlap & listing
BookingSchema.index({ counselorId: 1, start: 1, end: 1 });
BookingSchema.index({ studentId: 1, start: 1 });

export const Booking = mongoose.model("Booking", BookingSchema);
