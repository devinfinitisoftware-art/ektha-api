/* eslint-disable no-undef */
import {
    sendMessage,
    getConversations,
    getMessages,
    markAsRead,
    canChat,
} from "../services/chat.service.js";

export async function getChatList(req, res) {
    try {
        const conversations = await getConversations(
            req.user._id,
            req.user.role
        );
        res.json({ conversations });
    } catch (err) {
        console.error("Get chat list error:", err);
        res.status(500).json({ error: "INTERNAL_ERROR" });
    }
}

export async function getChatMessages(req, res) {
    try {
        const { conversationId } = req.params;
        const { limit, before } = req.query;

        const messages = await getMessages(conversationId, req.user._id, {
            limit: parseInt(limit) || 50,
            before,
        });

        res.json({ messages });
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ error: err.code, message: err.message });
        }
        console.error("Get messages error:", err);
        res.status(500).json({ error: "INTERNAL_ERROR" });
    }
}

export async function postMessage(req, res) {
    try {
        const { receiverId, content } = req.body;

        // Optional: Check if users can chat (based on approved booking)
        const canUsersChat = req.user.role === "student"
            ? await canChat(req.user._id, receiverId)
            : await canChat(receiverId, req.user._id);

        if (!canUsersChat) {
            return res.status(403).json({
                error: "CHAT_NOT_ALLOWED",
                message: "You can only chat after your first session is approved",
            });
        }

        const result = await sendMessage({
            senderId: req.user._id,
            receiverId,
            content,
        });

        res.status(201).json(result);
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ error: err.code, message: err.message });
        }
        console.error("Send message error:", err);
        res.status(500).json({ error: "INTERNAL_ERROR" });
    }
}

export async function markRead(req, res) {
    try {
        const { conversationId } = req.params;
        const result = await markAsRead(conversationId, req.user._id);
        res.json(result);
    } catch (err) {
        console.error("Mark read error:", err);
        res.status(500).json({ error: "INTERNAL_ERROR" });
    }
}

export async function checkChatAllowed(req, res) {
    try {
        const { counselorId } = req.params;
        const allowed = await canChat(req.user._id, counselorId);
        res.json({ allowed });
    } catch (err) {
        console.error("Check chat allowed error:", err);
        res.status(500).json({ error: "INTERNAL_ERROR" });
    }
}