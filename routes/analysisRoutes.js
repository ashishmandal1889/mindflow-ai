import express from "express";
import {
  synthesizeActionsController,
  analyzeSentimentController,
  analyzeSessionController,
} from "../controllers/analysisController.js";
import { authenticateFirebaseUser } from "../middleware/authMiddleware.js";
import { aiRateLimiter } from "../middleware/rateLimitMiddleware.js";

const router = express.Router();

router.post(
  "/synthesize-actions",
  authenticateFirebaseUser,
  aiRateLimiter,
  synthesizeActionsController
);

router.post(
  "/analyze-sentiment",
  authenticateFirebaseUser,
  aiRateLimiter,
  analyzeSentimentController
);

router.post(
  "/analyze-session",
  authenticateFirebaseUser,
  aiRateLimiter,
  analyzeSessionController
);

export default router;
