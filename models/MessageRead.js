import mongoose from "mongoose";

const MessageReadSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    lastReadAt: { type: Date, default: null },
  },
  { timestamps: true }
);

MessageReadSchema.index({ bookingId: 1, userId: 1 }, { unique: true });

export const MessageRead = mongoose.model("MessageRead", MessageReadSchema);
