import mongoose from "mongoose";
const { Schema } = mongoose;

const PaymentSchema = new Schema(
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
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "Booking",
      index: true,
      required: false,
    },
    serviceId: {
      type: Schema.Types.ObjectId,
      ref: "Service",
      index: true,
      required: false,
    },

    provider: {
      type: String,
      enum: ["stripe"],
      default: "stripe",
      index: true,
    },
    providerPaymentIntentId: { type: String, index: true }, 
    providerPaymentMethodId: { type: String },
    providerStatus: { type: String }, 

    currency: { type: String, default: "usd" },

    sessionAmount: { type: Number, required: true },

    totalChargeAmount: { type: Number, required: true },

    platformFeePercent: { type: Number, default: 5 },
    platformFeeAmount: { type: Number, default: 0 },

    commissionPercent: { type: Number, default: 0 },
    commissionAmount: { type: Number, default: 0 },

    applicationFeeAmount: { type: Number, default: 0 },

    counselorPayoutAmount: { type: Number, default: 0 },

    status: {
      type: String,
      enum: ["pending", "paid", "refunded", "failed"],
      default: "pending",
      index: true,
    },

    refundedAmount: { type: Number, default: 0 },
    refundReason: { type: String },
  },
  { timestamps: true, versionKey: false }
);

PaymentSchema.index({ studentId: 1, createdAt: -1 });
PaymentSchema.index({ counselorId: 1, createdAt: -1 });
PaymentSchema.index({ status: 1, createdAt: -1 });

export const Payment = mongoose.model("Payment", PaymentSchema);
