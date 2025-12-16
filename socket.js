// server/socket.js
import { Server } from "socket.io";
import { env } from "./config/env.js";
import { User } from "./models/User.js";
import { sendMessage, markAsRead } from "./services/chat.service.js";
import { logger } from "./utils/logger.js";
import { verifyAccess } from "./utils/jwt.js"; // Import your verify function

export function setupSocketIO(server) {
  const io = new Server(server, {
    cors: {
      origin: env.CORS_ORIGIN.split(",").map(origin => origin.trim()).filter(Boolean),
      credentials: true,
    },
    // Optional: Add ping timeout for better connection handling
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || 
                   socket.handshake.headers.authorization?.replace("Bearer ", "") ||
                   socket.handshake.query?.token;
      
      if (!token) {
        return next(new Error("Authentication error: No token provided"));
      }

      const decoded = verifyAccess(token); // This returns { sub, role, exp, iat }
      
      const user = await User.findById(decoded.sub).select("_id role firstName lastName email");
      
      if (!user) {
        return next(new Error("Authentication error: User not found"));
      }

      socket.user = {
        _id: user._id.toString(),
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        fullName: `${user.firstName} ${user.lastName}`.trim(),
      };

      logger.debug(`Socket authenticated: ${socket.user._id} (${socket.user.role})`);
      next();
    } catch (error) {
      logger.error({ error: error.message }, "Socket authentication failed");
      
      // Handle specific JWT errors
      if (error.name === 'TokenExpiredError') {
        return next(new Error("Authentication error: Token expired"));
      }
      if (error.name === 'JsonWebTokenError') {
        return next(new Error("Authentication error: Invalid token"));
      }
      
      next(new Error("Authentication error"));
    }
  });

  // Store connected users
  const connectedUsers = new Map(); // userId -> socketId
  const userRooms = new Map(); // userId -> Set of room names

  io.on("connection", (socket) => {
    const userId = socket.user._id;
    const userRole = socket.user.role;
    
    logger.info(`User connected: ${userId} (${userRole}) - socket: ${socket.id}`);
    
    // Store user connection
    connectedUsers.set(userId, socket.id);
    socket.join(`user:${userId}`);
    
    // Initialize rooms set for this user
    userRooms.set(userId, new Set([`user:${userId}`]));
    
    // Send welcome/connection confirmation
    socket.emit("connected", { 
      userId,
      user: socket.user,
      socketId: socket.id,
      timestamp: new Date().toISOString()
    });

    // Notify user's conversations that they're online
    emitUserStatus(io, userId, true);

    // Join conversation room
    socket.on("join_conversation", (conversationId) => {
      if (!conversationId) {
        socket.emit("error", { message: "conversationId is required" });
        return;
      }
      
      const roomName = `conversation:${conversationId}`;
      socket.join(roomName);
      
      // Track this room for the user
      if (userRooms.has(userId)) {
        userRooms.get(userId).add(roomName);
      }
      
      logger.debug(`User ${userId} joined conversation: ${conversationId}`);
      socket.emit("joined_conversation", { conversationId });
    });

    // Leave conversation room
    socket.on("leave_conversation", (conversationId) => {
      if (!conversationId) return;
      
      const roomName = `conversation:${conversationId}`;
      socket.leave(roomName);
      
      // Remove from tracking
      if (userRooms.has(userId)) {
        userRooms.get(userId).delete(roomName);
      }
      
      logger.debug(`User ${userId} left conversation: ${conversationId}`);
    });

    // Send message
    socket.on("send_message", async (data, callback) => {
      try {
        const { conversationId, content, receiverId } = data;
        
        // Validate required fields
        if (!conversationId || !content || !receiverId) {
          const error = { error: "MISSING_FIELDS", message: "conversationId, content, and receiverId are required" };
          if (callback) callback(error);
          socket.emit("error", error);
          return;
        }

        // Trim and validate content
        const trimmedContent = content.trim();
        if (trimmedContent.length === 0) {
          const error = { error: "EMPTY_CONTENT", message: "Message content cannot be empty" };
          if (callback) callback(error);
          return;
        }

        if (trimmedContent.length > 5000) {
          const error = { error: "CONTENT_TOO_LONG", message: "Message is too long" };
          if (callback) callback(error);
          return;
        }

        // Save message to database
        logger.debug(`Saving message from ${userId} to ${receiverId}: ${trimmedContent.substring(0, 50)}...`);
        
        const result = await sendMessage({
          senderId: userId,
          receiverId,
          content: trimmedContent,
        });

        // Prepare message data for clients
        const messageData = {
          ...result.message,
          _id: result.message._id.toString(),
          sender: {
            _id: socket.user._id,
            firstName: socket.user.firstName,
            lastName: socket.user.lastName,
            fullName: socket.user.fullName,
            role: socket.user.role,
          },
          conversationId: result.message.conversationId.toString(),
        };

        // Send acknowledgement to sender
        if (callback) {
          callback({
            success: true,
            message: messageData,
            conversation: result.conversation,
          });
        }

        // Also emit to sender for real-time update
        socket.emit("message_sent", {
          message: messageData,
          conversation: result.conversation,
        });

        // Emit to conversation room (for all participants in the conversation)
        io.to(`conversation:${conversationId}`).emit("new_message", {
          message: messageData,
          conversation: result.conversation,
          from: userId,
        });

        // Send notification to receiver if they're not in the conversation room
        // (they might have the conversation open but not joined the socket room)
        const receiverSocketId = connectedUsers.get(receiverId);
        if (receiverSocketId) {
          // Check if receiver is in this conversation room
          const receiverInRoom = userRooms.get(receiverId)?.has(`conversation:${conversationId}`);
          if (!receiverInRoom) {
            io.to(receiverSocketId).emit("message_notification", {
              message: messageData,
              conversation: result.conversation,
              from: socket.user,
            });
          }
        }

        logger.debug(`Message sent from ${userId} to ${receiverId} in conversation ${conversationId}`);
      } catch (error) {
        logger.error({ error, userId }, "Send message error");
        const errorResponse = {
          error: error.code || "MESSAGE_SEND_FAILED",
          message: error.message || "Failed to send message",
        };
        
        if (callback) {
          callback(errorResponse);
        } else {
          socket.emit("error", errorResponse);
        }
      }
    });

    // Mark messages as read
    socket.on("mark_read", async ({ conversationId }, callback) => {
      try {
        if (!conversationId) {
          const error = { error: "MISSING_FIELDS", message: "conversationId is required" };
          if (callback) callback(error);
          return;
        }

        const result = await markAsRead(conversationId, userId);
        
        // Notify other participants in the conversation
        socket.to(`conversation:${conversationId}`).emit("messages_read", {
          conversationId,
          userId,
          timestamp: new Date().toISOString(),
          unreadCount: 0,
        });

        if (callback) {
          callback({ success: true, ...result });
        }
        
        logger.debug(`Messages marked as read by ${userId} in conversation ${conversationId}`);
      } catch (error) {
        logger.error({ error, userId }, "Mark read error");
        if (callback) {
          callback({ error: "MARK_READ_FAILED", message: error.message });
        }
      }
    });

    // Typing indicator
    socket.on("typing", ({ conversationId, isTyping }) => {
      if (!conversationId) return;
      
      socket.to(`conversation:${conversationId}`).emit("user_typing", {
        userId,
        user: {
          _id: socket.user._id,
          firstName: socket.user.firstName,
          lastName: socket.user.lastName,
        },
        isTyping,
        conversationId,
        timestamp: new Date().toISOString(),
      });
      
      logger.debug(`User ${userId} ${isTyping ? 'started' : 'stopped'} typing in ${conversationId}`);
    });

    // Request user status
    socket.on("get_user_status", ({ userIds }) => {
      if (!Array.isArray(userIds)) return;
      
      const statuses = userIds.map(id => ({
        userId: id,
        online: connectedUsers.has(id),
        lastSeen: new Date().toISOString(),
      }));
      
      socket.emit("user_statuses", { statuses });
    });

    // Keep alive/ping
    socket.on("ping", (data) => {
      socket.emit("pong", { ...data, timestamp: new Date().toISOString() });
    });

    // Disconnect handling
    socket.on("disconnect", (reason) => {
      logger.info(`User disconnected: ${userId} (${userRole}) - reason: ${reason}`);
      
      // Clean up user data
      connectedUsers.delete(userId);
      userRooms.delete(userId);
      
      // Notify others about offline status
      emitUserStatus(io, userId, false);
    });

    // Error handling
    socket.on("error", (error) => {
      logger.error({ error, userId, userRole }, "Socket error");
    });
  });

  // Helper function to emit user status
  function emitUserStatus(io, userId, isOnline) {
    const statusEvent = {
      userId,
      online: isOnline,
      lastSeen: new Date().toISOString(),
    };
    
    // Emit to all connected clients
    io.emit("user_status", statusEvent);
  }

  // Helper function to get online users
  io.getOnlineUsers = () => {
    return Array.from(connectedUsers.keys());
  };

  // Helper function to get user's socket ID
  io.getUserSocketId = (userId) => {
    return connectedUsers.get(userId);
  };

  // Helper function to emit to specific user
  io.emitToUser = (userId, event, data) => {
    const socketId = connectedUsers.get(userId);
    if (socketId) {
      io.to(socketId).emit(event, data);
      return true;
    }
    return false;
  };

  // Helper function to check if user is online
  io.isUserOnline = (userId) => {
    return connectedUsers.has(userId);
  };

  // Helper function to get all rooms a user is in
  io.getUserRooms = (userId) => {
    return Array.from(userRooms.get(userId) || []);
  };

  logger.info("Socket.IO server initialized");
  return io;
}

// Export io instance for use in other files
let ioInstance = null;

export function getIO() {
  if (!ioInstance) {
    throw new Error("Socket.IO not initialized. Call setupSocketIO first.");
  }
  return ioInstance;
}

export function setIO(io) {
  ioInstance = io;
}