import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import path from "path";
import { fileURLToPath } from "url";

import "./config/firebase.js";

import configRoutes from "./routes/configRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import analysisRoutes from "./routes/analysisRoutes.js";
import interactionRoutes from "./routes/interactionRoutes.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const PORT = Number(process.env.PORT) || 8080;

/* Trust proxy headers on Render / Cloud Run for accurate rate limiting */
app.set("trust proxy", 1);

/* Security headers while keeping Google Sign-In popups working */
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  })
);

/* Configure cross-origin requests */
const allowedOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length
      ? (origin, callback) => {
          if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
          }
          return callback(new Error("CORS origin not allowed."));
        }
      : true,
    credentials: true,
  })
);

/* Parse JSON request bodies */
app.use(express.json({ limit: "2mb" }));

/* Parse URL-encoded request bodies */
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

/* Serve the frontend application */
app.use(express.static(path.join(__dirname, "public")));

/* Register health and client configuration routes */
app.use("/", configRoutes);

/* Register API routes */
app.use("/api", chatRoutes);
app.use("/api", analysisRoutes);
app.use("/api", interactionRoutes);

/* Return the frontend application for client-side routes */
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

/* Start the application server */
app.listen(PORT, "0.0.0.0", () => {
  console.log("=======================================================");
  console.log(`MindFlow AI running on port ${PORT}`);
  console.log("Architecture: MVC + Services");
  console.log("Firebase Authentication: Configured");
  console.log("AI Service: Configured (Streaming + Structured Outputs)");
  console.log("Cloud Run / Render: Ready");
  console.log("=======================================================");
});
