import mongoose from "mongoose";

const { Schema } = mongoose;
const discriminatorKey = "role";

const AddressSchema = new Schema(
  {
    line1: String,
    line2: String,
    city: String,
    state: String,
    zip: String,
    country: String,
  },
  { _id: false }
);

const PaymentMethodSchema = new Schema(
  {
    provider: { type: String, enum: ["stripe", "paypal"], default: "stripe" },
    externalId: String,
    isDefault: { type: Boolean, default: true },
  },
  { _id: false }
);

// Base user schema (single collection)
const BaseUserSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    firstName: String,
    lastName: String,
    phone: String,
    address: AddressSchema,
    backupEmail: String,
    twoFactorEnabled: { type: Boolean, default: false },

    // default Stripe as requested
    paymentMethods: {
      type: [PaymentMethodSchema],
      default: [{ provider: "stripe", isDefault: true }],
    },

    // discriminator key
    role: {
      type: String,
      required: true,
      enum: ["student", "counselor", "admin"],
      index: true,
    },

    // common flags
    status: {
      type: String,
      enum: ["active", "blocked", "pending"],
      default: "active",
      index: true,
    },
    verifiedAt: Date,
  },
  {
    timestamps: true,
    discriminatorKey,
    minimize: false,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        return ret;
      },
    },
  }
);

// Helpful virtual
BaseUserSchema.virtual("fullName").get(function () {
  return [this.firstName, this.lastName].filter(Boolean).join(" ");
});

// Text index for search (name/email + domain attrs)
BaseUserSchema.index({ email: "text", firstName: "text", lastName: "text" });

export const User = mongoose.model("User", BaseUserSchema);

// ---------- Student ----------
const StudentSchema = new Schema(
  {
    personal: {
      // mirror your UI labels
      topColleges: [String], // Top 3 colleges (array of strings)
      currentHighSchool: String,
      extracurriculars: [String], // Enter activity
      intendedMajor: String,
      academicInterests: [String], // tags
    },
    academic: {
      gradeLevel: String,
      gpa: Number, // 2.96
      apIbCourses: [String],
      satActScores: String, // keep freeform for MVP
    },
    awards: [{ title: String, description: String, date: Date }],
    volunteerWork: [
      { org: String, role: String, description: String, date: Date },
    ],
    clubsActivities: [
      { name: String, position: String, description: String, date: Date },
    ],
  },
  { _id: false }
);
StudentSchema.index({ "personal.topColleges": 1, "academic.gpa": -1 });

export const Student = User.discriminator("student", StudentSchema);

// ---------- Counselor ----------
const VerificationDocSchema = new Schema(
  {
    kind: {
      type: String,
      enum: ["license", "certification", "degree", "other"],
      default: "license",
    },
    name: String,
    url: String,
    status: {
      type: String,
      enum: ["not_uploaded", "uploaded", "approved", "rejected"],
      default: "not_uploaded",
    },
    uploadedAt: Date,
    notes: String,
  },
  { _id: false }
);

const CounselorSchema = new Schema(
  {
    bio: String,
    degree: String,
    subjects: [String], // “Subject they teach”
    hourlyRate: Number,
    topPlacedColleges: [String], // top 5 placed students colleges
    certificationsAwards: [String],
    specializedServices: [String],
    verification: {
      docs: [VerificationDocSchema],
      status: {
        type: String,
        enum: ["pending", "approved", "rejected"],
        default: "pending",
      },
      reviewedAt: Date,
      reviewerId: { type: Schema.Types.ObjectId, ref: "User" },
      reason: { type: String, trim: true, maxlength: 1000 },
    },
    ratingCount: { type: Number, default: 0 },
    ratingSum: { type: Number, default: 0 },
    ratingAvg: { type: Number, default: 0 },
  },
  { _id: false }
);
CounselorSchema.index({ subjects: 1, hourlyRate: 1 });
CounselorSchema.index({
  "verification.status": 1,
  hourlyRate: 1,
  ratingAvg: -1,
});

export const Counselor = User.discriminator("counselor", CounselorSchema);

// ---------- Admin ----------
const AdminSchema = new Schema(
  {
    permissions: [{ type: String }], // e.g., 'users.read','users.write','payouts.read'
  },
  { _id: false }
);

export const Admin = User.discriminator("admin", AdminSchema);
