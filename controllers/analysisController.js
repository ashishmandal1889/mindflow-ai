import crypto from "crypto";
import { generateContentWithFallback, Type } from "../services/aiService.js";

const VALID_PRIORITIES = ["High", "Medium", "Low"];
const VALID_CATEGORIES = ["Career", "Health", "Mindset", "Personal"];
const VALID_SENTIMENTS = [
  "Positive",
  "Reflective",
  "Constructive",
  "Challenged",
  "Optimistic",
];
const VALID_ENERGY_LEVELS = ["High", "Balanced", "Calm", "Depleted"];

const MAX_ANALYSIS_CONTENT = 24000;

/* Extract trimmed content from request body */
function extractContent(body) {
  const safeBody = body && typeof body === "object" ? body : {};
  const textContent =
    typeof safeBody.content === "string" ? safeBody.content.trim() : "";

  if (!textContent) {
    return { error: "Content is required." };
  }

  return {
    textContent: textContent.slice(0, MAX_ANALYSIS_CONTENT),
  };
}

/* Normalize action items returned by AI */
function normalizeActions(actions) {
  if (!Array.isArray(actions)) {
    return [];
  }

  return actions
    .filter(
      (action) =>
        action &&
        typeof action === "object" &&
        typeof action.title === "string" &&
        typeof action.nextStep === "string"
    )
    .map((action) => ({
      id:
        typeof action.id === "string" && action.id.trim()
          ? action.id.trim()
          : `act_${crypto.randomUUID().slice(0, 8)}`,
      title: action.title.trim().slice(0, 120),
      priority: VALID_PRIORITIES.includes(action.priority)
        ? action.priority
        : "Medium",
      category: VALID_CATEGORIES.includes(action.category)
        ? action.category
        : "Mindset",
      nextStep: action.nextStep.trim().slice(0, 260),
      completed: Boolean(action.completed),
      dueDate:
        typeof action.dueDate === "string" && action.dueDate.trim()
          ? action.dueDate.trim().slice(0, 20)
          : null,
    }))
    .filter((action) => action.title && action.nextStep)
    .slice(0, 4);
}

/* Normalize sentiment payload returned by AI */
function normalizeSentiment(data) {
  const clarityScore = Math.round(Number(data?.clarityScore));

  if (
    !VALID_SENTIMENTS.includes(data?.sentiment) ||
    !Number.isFinite(clarityScore) ||
    clarityScore < 1 ||
    clarityScore > 100 ||
    !VALID_ENERGY_LEVELS.includes(data?.energyLevel) ||
    !Array.isArray(data?.keyThemes)
  ) {
    return null;
  }

  const keyThemes = data.keyThemes
    .filter((theme) => typeof theme === "string" && theme.trim())
    .map((theme) => theme.trim().slice(0, 40))
    .slice(0, 3);

  if (!keyThemes.length) {
    return null;
  }

  return {
    sentiment: data.sentiment,
    clarityScore,
    energyLevel: data.energyLevel,
    keyThemes,
  };
}

/* Remove markdown formatting from JSON responses when needed */
function cleanJsonResponse(text) {
  if (!text || typeof text !== "string") {
    throw new Error("Empty AI response.");
  }

  let cleaned = text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstObject = cleaned.indexOf("{");
  const lastObject = cleaned.lastIndexOf("}");
  const firstArray = cleaned.indexOf("[");
  const lastArray = cleaned.lastIndexOf("]");

  if (
    firstArray !== -1 &&
    lastArray !== -1 &&
    (firstObject === -1 || firstArray < firstObject)
  ) {
    cleaned = cleaned.substring(firstArray, lastArray + 1);
  } else if (firstObject !== -1 && lastObject !== -1) {
    cleaned = cleaned.substring(firstObject, lastObject + 1);
  }

  return cleaned;
}

const ACTIONS_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      priority: { type: Type.STRING, enum: VALID_PRIORITIES },
      category: { type: Type.STRING, enum: VALID_CATEGORIES },
      nextStep: { type: Type.STRING },
    },
    required: ["title", "priority", "category", "nextStep"],
  },
};

const SENTIMENT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    sentiment: { type: Type.STRING, enum: VALID_SENTIMENTS },
    clarityScore: { type: Type.INTEGER },
    energyLevel: { type: Type.STRING, enum: VALID_ENERGY_LEVELS },
    keyThemes: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["sentiment", "clarityScore", "energyLevel", "keyThemes"],
};

const COMBINED_SESSION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    sentiment: { type: Type.STRING, enum: VALID_SENTIMENTS },
    clarityScore: { type: Type.INTEGER },
    energyLevel: { type: Type.STRING, enum: VALID_ENERGY_LEVELS },
    keyThemes: { type: Type.ARRAY, items: { type: Type.STRING } },
    actions: ACTIONS_SCHEMA,
  },
  required: [
    "title",
    "sentiment",
    "clarityScore",
    "energyLevel",
    "keyThemes",
    "actions",
  ],
};

function getFallbackActions() {
  return [
    {
      id: `act_${crypto.randomUUID().slice(0, 8)}`,
      title: "Document Key Insights",
      priority: "High",
      category: "Mindset",
      nextStep: "Write down 2 actionable learnings from today's session.",
      completed: false,
      dueDate: null,
    },
    {
      id: `act_${crypto.randomUUID().slice(0, 8)}`,
      title: "Set One Weekly Milestone",
      priority: "Medium",
      category: "Career",
      nextStep: "Block 15 minutes to focus on your most important goal.",
      completed: false,
      dueDate: null,
    },
  ];
}

function getFallbackSentiment() {
  return {
    sentiment: "Reflective",
    clarityScore: 82,
    energyLevel: "Balanced",
    keyThemes: ["Clarity", "Progress", "Focus"],
  };
}

/* Synthesize SMART action items from a reflection */
async function synthesizeActionsController(req, res) {
  try {
    const { textContent, error } = extractContent(req.body);
    if (error) {
      return res.status(400).json({
        error: "Validation Error",
        message: "Content is required to synthesize actions.",
      });
    }

    const systemInstruction =
      "Analyze the user's journal entry and extract 2-4 concrete, high-leverage SMART action items. Keep titles concise and nextStep specific to an immediate 5-15 minute step.";

    try {
      const result = await generateContentWithFallback({
        contents: [{ role: "user", parts: [{ text: textContent }] }],
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: ACTIONS_SCHEMA,
      });

      const actions = JSON.parse(cleanJsonResponse(result.text));
      const validActions = normalizeActions(actions);

      if (!validActions.length) {
        throw new Error("No valid action items returned.");
      }

      return res.status(200).json({
        actions: validActions,
        model: result.modelUsed,
        simulated: result.simulated || false,
      });
    } catch {
      console.warn("[SMART Actions] Using fallback actions.");
      return res.status(200).json({
        actions: getFallbackActions(),
        model: "AI Reflection Fallback",
        simulated: true,
      });
    }
  } catch (error) {
    console.error("[SMART Actions Controller] Analysis failed:", error);
    return res.status(500).json({
      error: "Synthesis Failed",
      message: "Unable to synthesize action items.",
    });
  }
}

/* Analyze emotional tone and mental clarity */
async function analyzeSentimentController(req, res) {
  try {
    const { textContent, error } = extractContent(req.body);
    if (error) {
      return res.status(400).json({
        error: "Validation Error",
        message: "Content is required.",
      });
    }

    const systemInstruction =
      "Analyze the emotional tone and mental clarity (1-100) of the user's journal entry and extract 1-3 short thematic keywords.";

    try {
      const result = await generateContentWithFallback({
        contents: [{ role: "user", parts: [{ text: textContent }] }],
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: SENTIMENT_SCHEMA,
      });

      const parsed = JSON.parse(cleanJsonResponse(result.text));
      const normalized = normalizeSentiment(parsed);

      if (!normalized) {
        throw new Error("Invalid sentiment data.");
      }

      return res.status(200).json({
        ...normalized,
        model: result.modelUsed,
        simulated: result.simulated || false,
      });
    } catch {
      console.warn("[Sentiment Analysis] Using fallback.");
      return res.status(200).json({
        ...getFallbackSentiment(),
        model: "AI Reflection Fallback",
        simulated: true,
      });
    }
  } catch (error) {
    console.error("[Sentiment Controller] Analysis failed:", error);
    return res.status(500).json({
      error: "Analysis Failed",
      message: "Unable to analyze reflection.",
    });
  }
}

/* Combined single-call session analysis: title + sentiment + clarity + themes + SMART actions */
async function analyzeSessionController(req, res) {
  try {
    const { textContent, error } = extractContent(req.body);
    if (error) {
      return res.status(400).json({
        error: "Validation Error",
        message: "Content is required.",
      });
    }

    const systemInstruction =
      "Analyze this journaling dialogue. Produce a concise 3-6 word session title, sentiment, mental clarity score (1-100), energy level, 1-3 short themes, and 2-4 concrete SMART action items with immediate next steps.";

    try {
      const result = await generateContentWithFallback({
        contents: [{ role: "user", parts: [{ text: textContent }] }],
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: COMBINED_SESSION_SCHEMA,
      });

      const parsed = JSON.parse(cleanJsonResponse(result.text));
      const sentiment = normalizeSentiment(parsed) || getFallbackSentiment();
      const actions = normalizeActions(parsed.actions);
      const title =
        typeof parsed.title === "string" && parsed.title.trim()
          ? parsed.title.trim().slice(0, 70)
          : "";

      return res.status(200).json({
        title,
        analysis: sentiment,
        actions: actions.length ? actions : getFallbackActions(),
        model: result.modelUsed,
        simulated: result.simulated || false,
      });
    } catch {
      console.warn("[Session Analysis] Using fallback.");
      return res.status(200).json({
        title: "",
        analysis: getFallbackSentiment(),
        actions: getFallbackActions(),
        model: "AI Reflection Fallback",
        simulated: true,
      });
    }
  } catch (error) {
    console.error("[Session Analysis Controller] Failed:", error);
    return res.status(500).json({
      error: "Analysis Failed",
      message: "Unable to analyze session.",
    });
  }
}

export {
  synthesizeActionsController,
  analyzeSentimentController,
  analyzeSessionController,
};
