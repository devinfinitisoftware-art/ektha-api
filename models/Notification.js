import mongoose from "mongoose";

const { Schema } = mongoose;

const UserNotificationSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // e.g. "booking.confirmed", "meeting.created"
    type: {
      type: String,
      required: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
      maxlength: 200,
    },

    message: {
      type: String,
      required: true,
      maxlength: 2000,
    },

    // Extra payload for frontend (bookingId, joinUrl, etc.)
    data: {
      type: Schema.Types.Mixed,
      default: {},
    },

    read: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

UserNotificationSchema.index({ userId: 1, createdAt: -1 });

export const UserNotification = mongoose.model(
  "UserNotification",
  UserNotificationSchema
);
