import express from "express";
import {
  getChatList,
  getChatMessages,
  postMessage,
  markRead,
  checkChatAllowed,
} from "../../controllers/chat.controller.js";
import { requireAuth } from "../../middleware/auth.js";

const router = express.Router();


router.get("/conversations", requireAuth, getChatList);
router.get("/conversations/:conversationId/messages",requireAuth, getChatMessages);
router.post("/messages",requireAuth, postMessage);
router.post("/conversations/:conversationId/read",requireAuth, markRead);
router.get("/can-chat/:counselorId",requireAuth, checkChatAllowed);

export default router;