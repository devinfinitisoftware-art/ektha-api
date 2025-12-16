import mongoose from "mongoose";
const { Schema } = mongoose;

const MessageSchema = new Schema(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      index: true,
      required: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
      required: true,
    },
    receiverId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
      required: true,
    },
    content: {
      type: String,
      required: true,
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
  { timestamps: true, versionKey: false }
);

// For fetching messages in a conversation
MessageSchema.index({ conversationId: 1, createdAt: 1 });

// For unread counts
MessageSchema.index({ receiverId: 1, read: 1, conversationId: 1 });

export const Message = mongoose.model("Message", MessageSchema);