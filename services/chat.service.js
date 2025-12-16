import { Booking } from "../models/Booking.js";
import { Conversation } from "../models/Conversation.js";
import { Message } from "../models/Message.js";

/**
 * Get or create conversation when first booking is approved
 */
export async function getOrCreateConversation(booking) {
  // Check if conversation already exists
  let conversation = await Conversation.findOne({
    studentId: booking.studentId,
    counselorId: booking.counselorId,
    archived: false,
  });

  if (!conversation) {
    // Create new conversation
    conversation = await Conversation.create({
      participants: [booking.studentId, booking.counselorId],
      studentId: booking.studentId,
      counselorId: booking.counselorId,
      firstBookingId: booking._id,
      lastMessage: null,
      unreadCount: 0,
    });
  }

  return conversation;
}

/**
 * Send a message
 */
export async function sendMessage({
  senderId,
  receiverId,
  content,
}) {
  // Find conversation
  const conversation = await Conversation.findOne({
    studentId: { $in: [senderId, receiverId] },
    counselorId: { $in: [senderId, receiverId] },
    archived: false,
  });

  if (!conversation) {
    throw {
      status: 404,
      code: "CONVERSATION_NOT_FOUND",
      message: "No conversation found between users",
    };
  }

  // Create message
  const message = await Message.create({
    conversationId: conversation._id,
    senderId,
    receiverId,
    content,
    read: false,
  });

  // Update conversation last message and unread count
  conversation.lastMessage = {
    content,
    senderId,
    createdAt: message.createdAt,
  };
  conversation.unreadCount += 1;
  await conversation.save();

  return {
    message: message.toObject(),
    conversation: conversation.toObject(),
  };
}

/**
 * Get conversation list for a user
 */
export async function getConversations(userId, role) {
    const query = role === "counselor" 
      ? { counselorId: userId, archived: false }
      : { studentId: userId, archived: false };
  
    const conversations = await Conversation.find(query)
      .populate(
        role === "counselor" ? "studentId" : "counselorId",
        "firstName lastName fullName avatarUrl email"
      )
      .sort({ updatedAt: -1 })
      .lean();
  
    // Transform the response to be consistent
    return conversations.map(conv => {
      const transformed = { ...conv };
      
      if (role === "counselor") {
        // Counselor view - student data
        if (conv.studentId && typeof conv.studentId === 'object') {
          transformed.student = {
            _id: conv.studentId._id,
            firstName: conv.studentId.firstName,
            lastName: conv.studentId.lastName,
            fullName: conv.studentId.fullName,
            email: conv.studentId.email,
            avatarUrl: conv.studentId.avatarUrl
          };
          // Keep studentId as string for consistency
          transformed.studentId = conv.studentId._id;
        }
        // counselorId should always be the current user (string)
        transformed.counselorId = userId;
      } else {
        // Student view - counselor data
        if (conv.counselorId && typeof conv.counselorId === 'object') {
          transformed.counselor = {
            _id: conv.counselorId._id,
            firstName: conv.counselorId.firstName,
            lastName: conv.counselorId.lastName,
            fullName: conv.counselorId.fullName,
            email: conv.counselorId.email,
            avatarUrl: conv.counselorId.avatarUrl
          };
          // Keep counselorId as string for consistency
          transformed.counselorId = conv.counselorId._id;
        }
        // studentId should always be the current user (string)
        transformed.studentId = userId;
      }
      
      return transformed;
    });
  }

/**
 * Get messages in a conversation
 */
export async function getMessages(conversationId, userId, { limit = 50, before } = {}) {
  // Verify user is part of conversation
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    throw {
      status: 404,
      code: "CONVERSATION_NOT_FOUND",
      message: "Conversation not found",
    };
  }

  if (!conversation.participants.some(p => p.toString() === userId.toString())) {
    throw {
      status: 403,
      code: "FORBIDDEN",
      message: "You are not part of this conversation",
    };
  }

  // Build query
  const query = { conversationId };
  if (before) {
    query.createdAt = { $lt: new Date(before) };
  }

  const messages = await Message.find(query)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate("senderId", "firstName lastName fullName avatarUrl")
    .lean();

  return messages.reverse(); // Return in chronological order
}

/**
 * Mark messages as read
 */
export async function markAsRead(conversationId, userId) {
  // Update all unread messages for this user in conversation
  const result = await Message.updateMany(
    {
      conversationId,
      receiverId: userId,
      read: false,
    },
    {
      $set: {
        read: true,
        readAt: new Date(),
      },
    }
  );

  // Reset unread count in conversation
  if (result.modifiedCount > 0) {
    await Conversation.findByIdAndUpdate(conversationId, {
      unreadCount: 0,
    });
  }

  return { markedRead: result.modifiedCount };
}

/**
 * Check if users can chat (based on first approved booking)
 */
export async function canChat(studentId, counselorId) {
  // Check if there's at least one approved booking
  const booking = await Booking.findOne({
    studentId,
    counselorId,
    status: { $in: ["confirmed", "completed"] },
  }).sort({ createdAt: 1 }); // Get the first one

  return !!booking;
}

/**
 * Initialize chat when booking is approved
 */
export async function initializeChatOnBookingApproval(bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking || booking.status !== "confirmed") {
    return null;
  }

  // Create or get conversation
  const conversation = await getOrCreateConversation(booking);
  
  return conversation;
}