import mongoose from "mongoose";

const { Schema } = mongoose;
const discriminatorKey = "role";

// full name added in schema by talha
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

const GoogleCalendarSchema = new Schema(
  {
    connected: { type: Boolean, default: false },
    email: String, // Google account email
    refreshToken: String, // long-lived, used to get new access tokens
    accessToken: String, // short-lived
    scope: String,
    tokenType: String,
    expiryDate: Date,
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
    fullName: { type: String, index: true }, // ✅ stored full name
    phone: String,
    address: AddressSchema,
    backupEmail: String,
    twoFactorEnabled: { type: Boolean, default: false },

    avatarKey: { type: String, default: null },
    avatarUrl: { type: String, default: null },

    paymentMethods: {
      type: [PaymentMethodSchema],
      default: [{ provider: "stripe", isDefault: true }],
    },

    googleCalendar: {
      type: GoogleCalendarSchema,
      default: { connected: false },
    },

    role: {
      type: String,
      required: true,
      enum: ["student", "counselor", "admin"],
      index: true,
    },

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

//  Virtual still useful for fallback or auto-calculation
BaseUserSchema.virtual("computedFullName").get(function () {
  return [this.firstName, this.lastName].filter(Boolean).join(" ");
});

//  Middleware to auto-set fullName before save
BaseUserSchema.pre("save", function (next) {
  if (
    !this.fullName ||
    this.isModified("firstName") ||
    this.isModified("lastName")
  ) {
    this.fullName = [this.firstName, this.lastName].filter(Boolean).join(" ");
  }
  next();
});

// Text index for search (name/email)
BaseUserSchema.index({
  email: "text",
  firstName: "text",
  lastName: "text",
  fullName: "text",
});

export const User = mongoose.model("User", BaseUserSchema);

// ---------- Student ----------
const StudentSchema = new Schema(
  {
    personal: {
      topColleges: [String],
      currentHighSchool: String,
      extracurriculars: [String],
      intendedMajor: String,
      academicInterests: [String],
    },
    academic: {
      gradeLevel: String,
      gpa: Number,
      apIbCourses: [String],
      satActScores: String,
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
    subjects: [String],
    hourlyRate: Number,
    topPlacedColleges: [String],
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
    permissions: [{ type: String }],
  },
  { _id: false }
);

export const Admin = User.discriminator("admin", AdminSchema);
