import mongoose from "mongoose";
const { Schema } = mongoose;

const ServiceSchema = new Schema(
  {
    title: { type: String, required: true, index: true },
    category: { type: String, index: true }, // e.g. "college_selection", "application_assistance"
    description: { type: String, default: "" },

    basePrice: { type: Number, min: 1, required: true }, // USD/hour equivalent
    durationMin: { type: Number, min: 15, max: 240, default: 60 }, // default 60 minutes

    counselorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // For search/filter display (optional, derived from counselor.profile)
    location: { type: String, index: true }, // e.g. "US/NY/New York"

    // Rating aggregates (updated by reviews module later)
    ratingAvg: { type: Number, min: 0, max: 5, default: 0, index: true },
    ratingSum: { type: Number, default: 0 },
    ratingCount: { type: Number, min: 0, default: 0 },

    // Visibility & moderation
    isActive: { type: Boolean, default: false, index: true }, // visible to public
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
  },
  { timestamps: true, versionKey: false }
);

// Full-text index for quick search
ServiceSchema.index({ title: "text", description: "text" });

export const Service = mongoose.model("Service", ServiceSchema);
