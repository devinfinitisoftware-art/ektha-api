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
    annotatedUrl: { type: String, default: null },
    annotatedS3Key: { type: String, default: null },
    annotatedContentType: { type: String, default: null },
    annotatedSizeBytes: { type: Number, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false, timestamps: { createdAt: true, updatedAt: false } }
);

const SharedSchema = new mongoose.Schema(
  {
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking" },
    counselorId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    sharedAt: Date,
    revokedAt: Date,
  },
  { _id: false }
);

const DocumentSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    // Either Google Drive link…
    url: { type: String, default: null },
    source: { type: String, enum: [null, "google_drive"], default: null },
    fileId: { type: String, default: null },

    // …or S3-backed blob
    s3Key: { type: String, default: null, index: true },
    contentType: { type: String, default: null },
    sizeBytes: { type: Number, default: null },

    // Common
    title: { type: String, trim: true },

    shared: SharedSchema,
    feedback: [FeedbackSchema],
  },
  { timestamps: true, versionKey: false }
);


// Prevent duplicate doc entries for same user+url
DocumentSchema.index({ ownerId: 1, url: 1 }, { unique: true });
// Query helpers
DocumentSchema.index({ ownerId: 1, "shared.bookingId": 1, updatedAt: -1 });


export const Document = mongoose.model("Document", DocumentSchema);
