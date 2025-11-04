import mongoose from "mongoose";

const MessageSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    text: {
      type: String,
      trim: true,
      minlength: 1,
      maxlength: 4000,
      required: true,
    },
    // for future: attachments (optional)
    attachments: [{ type: String, trim: true }],
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Fast pagination within a room
MessageSchema.index({ bookingId: 1, createdAt: -1, _id: -1 });

export const Message = mongoose.model("Message", MessageSchema);
