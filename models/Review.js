import mongoose from "mongoose";

const ReviewSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    counselorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      required: false,
      index: true,
    },

    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 2000, default: "" },
    anonymous: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: true } }
);

// Ensure one review per booking by the student
ReviewSchema.index({ bookingId: 1, studentId: 1 }, { unique: true });

// Helpful secondary indexes
ReviewSchema.index({ serviceId: 1, createdAt: -1 });
ReviewSchema.index({ counselorId: 1, createdAt: -1 });

export const Review = mongoose.model("Review", ReviewSchema);
