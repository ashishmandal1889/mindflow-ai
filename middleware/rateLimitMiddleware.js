import { rateLimit, ipKeyGenerator } from "express-rate-limit";

/* Key requests by authenticated Firebase UID, falling back cleanly to normalized IP */
function getRateLimitKey(req) {
  return req.user?.uid || ipKeyGenerator(req.ip || "127.0.0.1");
}

/* Rate limit AI generation and analysis routes per authenticated user */
const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getRateLimitKey,
  message: {
    error: "Rate Limit Exceeded",
    message:
      "You have sent too many AI requests in a short time. Please wait a minute and try again.",
  },
});

/* General API rate limiter */
const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getRateLimitKey,
  message: {
    error: "Rate Limit Exceeded",
    message: "Too many requests. Please slow down and try again shortly.",
  },
});

export { aiRateLimiter, apiRateLimiter };
