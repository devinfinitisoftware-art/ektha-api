/* eslint-disable no-unused-vars */
// server/socket.js
import { Server } from "socket.io";
import { env } from "./config/env.js";
import { User } from "./models/User.js";
import { sendMessage, markAsRead, getConversations } from "./services/chat.service.js";
import { logger } from "./utils/logger.js";
import { verifyAccess } from "./utils/jwt.js";

export function setupSocketIO(server) {
  const io = new Server(server, {
    cors: {
      origin: env.CORS_ORIGIN.split(",").map(origin => origin.trim()).filter(Boolean),
      credentials: true,
    },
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

      const decoded = verifyAccess(token);
      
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
      
      if (error.name === 'TokenExpiredError') {
        return next(new Error("Authentication error: Token expired"));
      }
      if (error.name === 'JsonWebTokenError') {
        return next(new Error("Authentication error: Invalid token"));
      }
      
      next(new Error("Authentication error"));
    }
  });

  const connectedUsers = new Map();
  const userRooms = new Map();

  io.on("connection", (socket) => {
    const userId = socket.user._id;
    const userRole = socket.user.role;
    
    logger.info(`✅ User connected: ${userId} (${userRole}) - socket: ${socket.id}`);
    
    connectedUsers.set(userId, socket.id);
    socket.join(`user:${userId}`);
    
    userRooms.set(userId, new Set([`user:${userId}`]));
    
    socket.emit("connected", { 
      userId,
      user: socket.user,
      socketId: socket.id,
      timestamp: new Date().toISOString()
    });

    emitUserStatus(io, userId, true);

    socket.on("join_conversation", (conversationId) => {
      if (!conversationId) {
        socket.emit("error", { message: "conversationId is required" });
        return;
      }
      
      const roomName = `conversation:${conversationId}`;
      socket.join(roomName);
      
      if (userRooms.has(userId)) {
        userRooms.get(userId).add(roomName);
      }
      
      logger.info(`👥 User ${userId} joined conversation: ${conversationId}`);
      socket.emit("joined_conversation", { conversationId });
    });

    socket.on("leave_conversation", (conversationId) => {
      if (!conversationId) return;
      
      const roomName = `conversation:${conversationId}`;
      socket.leave(roomName);
      
      if (userRooms.has(userId)) {
        userRooms.get(userId).delete(roomName);
      }
      
      logger.debug(`User ${userId} left conversation: ${conversationId}`);
    });

    socket.on("send_message", async (data, callback) => {
      try {
        const { conversationId, content, receiverId } = data;
        
        if (!conversationId || !content || !receiverId) {
          const error = { error: "MISSING_FIELDS", message: "conversationId, content, and receiverId are required" };
          if (callback) callback(error);
          socket.emit("error", error);
          return;
        }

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

        logger.info(`💬 Message from ${userId} to ${receiverId}: ${trimmedContent.substring(0, 50)}...`);
        
        const result = await sendMessage({
          senderId: userId,
          receiverId,
          content: trimmedContent,
        });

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

        if (callback) {
          callback({
            success: true,
            message: messageData,
            conversation: result.conversation,
          });
        }

        socket.emit("message_sent", {
          message: messageData,
          conversation: result.conversation,
        });

        // 🔥 FIX 1: ALWAYS emit to conversation room
        io.to(`conversation:${conversationId}`).emit("new_message", {
          message: messageData,
          conversation: result.conversation,
          from: userId,
        });

        logger.info(`📢 Broadcasted to conversation:${conversationId}`);

        // 🔥 FIX 2: ALWAYS send to receiver as well
        const receiverSocketId = connectedUsers.get(receiverId);
        if (receiverSocketId) {
          io.to(receiverSocketId).emit("new_message", {
            message: messageData,
            conversation: result.conversation,
            from: userId,
          });
          
          logger.info(`📨 Direct message to receiver ${receiverId}`);
        } else {
          logger.info(`Receiver ${receiverId} is offline`);
        }

        logger.info(`✅ Message sent successfully from ${userId} to ${receiverId}`);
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

    socket.on("mark_read", async ({ conversationId }, callback) => {
      try {
        if (!conversationId) {
          const error = { error: "MISSING_FIELDS", message: "conversationId is required" };
          if (callback) callback(error);
          return;
        }

        const result = await markAsRead(conversationId, userId);
        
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

    socket.on("get_user_status", ({ userIds }) => {
      if (!Array.isArray(userIds)) return;
      
      const statuses = userIds.map(id => ({
        userId: id,
        online: connectedUsers.has(id),
        lastSeen: new Date().toISOString(),
      }));
      
      socket.emit("user_statuses", { statuses });
    });

    socket.on("ping", (data) => {
      socket.emit("pong", { ...data, timestamp: new Date().toISOString() });
    });

    socket.on("disconnect", (reason) => {
      logger.info(`❌ User disconnected: ${userId} (${userRole}) - reason: ${reason}`);
      
      connectedUsers.delete(userId);
      userRooms.delete(userId);
      
      emitUserStatus(io, userId, false);
    });

    socket.on("error", (error) => {
      logger.error({ error, userId, userRole }, "Socket error");
    });
  });

  function emitUserStatus(io, userId, isOnline) {
    const statusEvent = {
      userId,
      online: isOnline,
      lastSeen: new Date().toISOString(),
    };
    
    io.emit("user_status", statusEvent);
    
    logger.info(`👤 User ${userId} is now ${isOnline ? 'online' : 'offline'}`);
  }

  io.getOnlineUsers = () => {
    return Array.from(connectedUsers.keys());
  };

  io.getUserSocketId = (userId) => {
    return connectedUsers.get(userId);
  };

  io.emitToUser = (userId, event, data) => {
    const socketId = connectedUsers.get(userId);
    if (socketId) {
      io.to(socketId).emit(event, data);
      return true;
    }
    return false;
  };

  io.isUserOnline = (userId) => {
    return connectedUsers.has(userId);
  };

  io.getUserRooms = (userId) => {
    return Array.from(userRooms.get(userId) || []);
  };

  logger.info("Socket.IO server initialized");
  return io;
}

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