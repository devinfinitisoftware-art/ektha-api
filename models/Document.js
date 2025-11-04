import mongoose from "mongoose";

const FeedbackSchema = new mongoose.Schema(
  {
    counselorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
    },
    note: { type: String, trim: true, maxlength: 4000 },
    annotatedUrl: { type: String, trim: true }, // link to annotated file (Drive/Dropbox/etc)
  },
  { _id: false, timestamps: { createdAt: true, updatedAt: false } }
);

const DocumentSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    }, // student
    title: { type: String, trim: true, maxlength: 256 },
    url: { type: String, trim: true, required: true }, // Google Drive (or any)
    source: { type: String, enum: ["drive", "other"], default: "drive" },
    fileId: { type: String, trim: true }, // extracted from drive link if possible
    mimeType: { type: String, trim: true },
    sizeBytes: { type: Number },

    // Single active share at a time
    shared: {
      bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking" },
      counselorId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      sharedAt: { type: Date },
      revokedAt: { type: Date, default: null },
    },

    feedback: [FeedbackSchema],
  },
  { timestamps: true }
);

// Prevent duplicate doc entries for same user+url
DocumentSchema.index({ ownerId: 1, url: 1 }, { unique: true });
// Query helpers
DocumentSchema.index({ "shared.bookingId": 1 });
DocumentSchema.index({ "shared.counselorId": 1, "shared.revokedAt": 1 });

export const Document = mongoose.model("Document", DocumentSchema);
