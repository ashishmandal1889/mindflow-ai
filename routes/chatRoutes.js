import express from "express";
import {
  chatController,
  chatStreamController,
  summarizeSessionController,
  weeklyReviewController,
} from "../controllers/chatController.js";
import { authenticateFirebaseUser } from "../middleware/authMiddleware.js";
import { aiRateLimiter } from "../middleware/rateLimitMiddleware.js";

const router = express.Router();

/* Protect AI chat endpoints with Firebase authentication and rate limiting */
router.post("/chat", authenticateFirebaseUser, aiRateLimiter, chatController);
router.post(
  "/chat/stream",
  authenticateFirebaseUser,
  aiRateLimiter,
  chatStreamController
);
router.post(
  "/chat/summarize",
  authenticateFirebaseUser,
  aiRateLimiter,
  summarizeSessionController
);
router.post(
  "/weekly-review",
  authenticateFirebaseUser,
  aiRateLimiter,
  weeklyReviewController
);

export default router;
