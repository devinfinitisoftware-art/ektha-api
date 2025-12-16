import mongoose from "mongoose";
const { Schema } = mongoose;

const ConversationSchema = new Schema(
  {
    participants: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
    ],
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
    firstBookingId: {
      type: Schema.Types.ObjectId,
      ref: "Booking",
      index: true,
      required: true,
    },
    lastMessage: {
      content: String,
      senderId: Schema.Types.ObjectId,
      createdAt: Date,
    },
    unreadCount: {
      type: Number,
      default: 0,
    },
    // Soft delete flag (if needed)
    archived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true, versionKey: false }
);

// For fetching conversations for a user
ConversationSchema.index({ participants: 1, updatedAt: -1 });

// For checking if conversation already exists between users
ConversationSchema.index(
  { studentId: 1, counselorId: 1 },
  { unique: true }
);

// For chat list ordering
ConversationSchema.index({ updatedAt: -1 });

export const Conversation = mongoose.model("Conversation", ConversationSchema);