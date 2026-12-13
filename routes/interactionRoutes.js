import express from "express";
import {
  createInteractionController,
  updateInteractionController,
  getInteractionsController,
  getInteractionController,
  deleteInteractionController,
  deleteAllInteractionsController,
} from "../controllers/interactionController.js";
import { authenticateFirebaseUser } from "../middleware/authMiddleware.js";
import { apiRateLimiter } from "../middleware/rateLimitMiddleware.js";

const router = express.Router();

router.use("/interactions", authenticateFirebaseUser, apiRateLimiter);

router.get("/interactions", getInteractionsController);
router.get("/interactions/:id", getInteractionController);
router.post("/interactions", createInteractionController);
router.patch("/interactions/:id", updateInteractionController);
router.delete("/interactions/:id", deleteInteractionController);
router.delete("/interactions", deleteAllInteractionsController);

export default router;
