import {
  generateContentWithFallback,
  generateContentStreamWithFallback,
  Type,
} from "../services/aiService.js";

const MAX_MESSAGE_LENGTH = 12000;

const TONE_GUIDES = {
  empathetic:
    "Warm, validating, gentle, and emotionally attuned. Prioritize helping the user feel heard before nudging toward action.",
  direct:
    "Concise, executive, and action-oriented. Cut fluff, surface the core trade-off quickly, and give crisp next steps.",
  analytical:
    "Structured, objective, and pattern-focused. Break thoughts into root causes, assumptions, and concrete options.",
  gentle:
    "Calm, unhurried, and grounding. Offer low-pressure reflections and small, manageable steps.",
};

const FRAMEWORK_GUIDES = {
  "Morning Intention":
    "Guide the user to clarify their top 1-2 priorities, anticipate one likely friction point, and set an intentional mindset for the day.",
  "Evening Wind-Down":
    "Help the user decompress, acknowledge what went well, release unfinished tasks into tomorrow's plan, and close the day calmly.",
  "CBT Thought Reframe":
    "Gently help the user identify the automatic thought, inspect the evidence for and against it, spot any cognitive distortion without judgment, and form a balanced alternative perspective.",
  "Decision Matrix":
    "Help the user frame the decision clearly, weigh criteria, second-order consequences, reversibility, and emotional alignment.",
  "Weekly Retro":
    "Guide a structured review: wins and energy-givers, friction points and energy-drains, key lessons, and 1-2 adjustments for next week.",
};

/* Normalize conversation history into Gemini Content[] format */
function formatHistoryForGemini(history) {
  const formatted = [];
  if (!Array.isArray(history)) {
    return formatted;
  }

  for (const entry of history.slice(-12)) {
    if (!entry || typeof entry !== "object") {
      continue;
    }

    if (entry.role && Array.isArray(entry.parts)) {
      formatted.push({
        role: entry.role === "model" ? "model" : "user",
        parts: entry.parts,
      });
      continue;
    }

    if (entry.role && typeof entry.text === "string" && entry.text.trim()) {
      formatted.push({
        role:
          entry.role === "assistant" || entry.role === "model"
            ? "model"
            : "user",
        parts: [{ text: entry.text.slice(0, MAX_MESSAGE_LENGTH) }],
      });
    }
  }

  return formatted;
}

/* Build system instruction tailored to assistant or reflection mode */
function buildChatSystemInstruction({
  mode,
  context,
  framework,
  tone,
  sessionSummary,
}) {
  if (mode === "assistant") {
    const toneHint =
      tone === "direct"
        ? "Be direct and concise."
        : tone === "analytical"
        ? "Be clear and structured."
        : "Be natural, clear, and concise.";

    return `
You are MindFlow AI, a helpful AI assistant.

Rules:
- Answer only what the user asked, directly and naturally.
- Keep replies short and proportional to the question (1-3 sentences for simple questions; only use lists or details when asked or clearly needed).
- Do not add filler intros, unsolicited advice, or unnecessary follow-up questions.
- ${toneHint}
${
  sessionSummary
    ? `\nEarlier Conversation Summary:\n${sessionSummary}`
    : ""
}
`.trim();
  }

  const toneDescription =
    TONE_GUIDES[tone] || TONE_GUIDES.empathetic;
  const frameworkDescription =
    FRAMEWORK_GUIDES[framework] || "";

  return `
You are MindFlow AI, a calm reflection companion.

Rules:
- Reply briefly and naturally (2-4 sentences) to what the user shared.
- Avoid long bullet lists or repetitive templates unless the user asks for a breakdown.
- Include at most one short, relevant question if helpful.

Tone (${tone || "empathetic"}): ${toneDescription}
Focus: ${context || "General Reflection"}
${
  frameworkDescription
    ? `Framework (${framework}): ${frameworkDescription}`
    : ""
}
${
  sessionSummary
    ? `Earlier Summary: ${sessionSummary}`
    : ""
}
`.trim();
}

/* Validate and extract chat request fields */
function parseChatRequest(body) {
  const safeBody = body && typeof body === "object" ? body : {};
  const message =
    typeof safeBody.message === "string" ? safeBody.message.trim() : "";

  if (!message) {
    return { error: "Message cannot be empty." };
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return {
      error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
    };
  }

  const mode =
    safeBody.mode === "reflection" ? "reflection" : "assistant";
  const history = Array.isArray(safeBody.history) ? safeBody.history : [];
  const context =
    typeof safeBody.context === "string" && safeBody.context.trim()
      ? safeBody.context.trim().slice(0, 120)
      : "General Reflection";
  const framework =
    typeof safeBody.framework === "string"
      ? safeBody.framework.trim().slice(0, 80)
      : "";
  const tone =
    typeof safeBody.tone === "string" && TONE_GUIDES[safeBody.tone]
      ? safeBody.tone
      : "empathetic";
  const sessionSummary =
    typeof safeBody.sessionSummary === "string"
      ? safeBody.sessionSummary.trim().slice(0, 1500)
      : "";

  const formattedContents = formatHistoryForGemini(history);
  formattedContents.push({
    role: "user",
    parts: [{ text: message }],
  });

  return {
    message,
    formattedContents,
    systemInstruction: buildChatSystemInstruction({
      mode,
      context,
      framework,
      tone,
      sessionSummary,
    }),
  };
}

/* Handle standard non-streaming AI chat requests */
async function chatController(req, res) {
  try {
    const parsed = parseChatRequest(req.body);
    if (parsed.error) {
      return res.status(400).json({
        error: "Validation Error",
        message: parsed.error,
      });
    }

    const result = await generateContentWithFallback({
      contents: parsed.formattedContents,
      systemInstruction: parsed.systemInstruction,
    });

    return res.status(200).json({
      reply: result.text,
      model: result.modelUsed,
      userId: req.user?.uid || null,
      simulated: result.simulated || false,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[Chat Controller] AI generation failed:", error);

    return res.status(500).json({
      error: "Generation Failed",
      message:
        "Sorry, I could not process your message right now. Please try again.",
    });
  }
}

/* Stream AI chat replies over Server-Sent Events (SSE) */
async function chatStreamController(req, res) {
  const parsed = parseChatRequest(req.body);
  if (parsed.error) {
    return res.status(400).json({
      error: "Validation Error",
      message: parsed.error,
    });
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const abortController = new AbortController();
  let closed = false;

  req.on("close", () => {
    closed = true;
    abortController.abort();
  });

  const sendEvent = (event, payload) => {
    if (closed || res.writableEnded) {
      return;
    }
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    sendEvent("meta", { status: "streaming" });

    const result = await generateContentStreamWithFallback({
      contents: parsed.formattedContents,
      systemInstruction: parsed.systemInstruction,
      signal: abortController.signal,
      onChunk: (delta) => {
        sendEvent("delta", { text: delta });
      },
    });

    if (!closed) {
      sendEvent("done", {
        reply: result.text,
        model: result.modelUsed,
        userId: req.user?.uid || null,
        simulated: result.simulated || false,
        timestamp: new Date().toISOString(),
      });
    }
  } catch (error) {
    console.error("[Chat Stream Controller] Failed:", error);
    sendEvent("error", {
      message:
        "Sorry, I could not complete that response. Please try again.",
    });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
}

/* Condense older conversation turns into a concise rolling memory summary + title */
async function summarizeSessionController(req, res) {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const history = Array.isArray(body.history) ? body.history : [];

    if (!history.length) {
      return res.status(400).json({
        error: "Validation Error",
        message: "History is required to summarize a session.",
      });
    }

    const transcript = history
      .slice(0, 30)
      .map((item) => `${item?.role || "user"}: ${String(item?.text || "").slice(0, 800)}`)
      .join("\n");

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: "Concise 3 to 6 word journal session title",
        },
        summary: {
          type: Type.STRING,
          description:
            "2 to 3 sentence neutral summary preserving key facts, emotions, and decisions",
        },
      },
      required: ["title", "summary"],
    };

    try {
      const result = await generateContentWithFallback({
        contents: [{ role: "user", parts: [{ text: transcript }] }],
        systemInstruction:
          "Generate a concise 3-6 word session title and a 2-3 sentence continuity summary of the journaling conversation.",
        responseMimeType: "application/json",
        responseSchema,
      });

      const parsed = JSON.parse(result.text);
      return res.status(200).json({
        title: String(parsed.title || "Reflection Session").trim().slice(0, 80),
        summary: String(parsed.summary || "").trim().slice(0, 1200),
        model: result.modelUsed,
        simulated: result.simulated || false,
      });
    } catch {
      const firstUser = history.find((h) => h?.role === "user")?.text || "Reflection Session";
      return res.status(200).json({
        title: firstUser.trim().slice(0, 48),
        summary: "",
        model: "AI Reflection Fallback",
        simulated: true,
      });
    }
  } catch (error) {
    console.error("[Summarize Session] Failed:", error);
    return res.status(500).json({
      error: "Summarization Failed",
      message: "Unable to summarize session.",
    });
  }
}

/* Generate an AI Weekly Digest across recent reflections */
async function weeklyReviewController(req, res) {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const entries = Array.isArray(body.entries) ? body.entries : [];

    if (!entries.length) {
      return res.status(400).json({
        error: "Validation Error",
        message: "At least one reflection is needed to generate a weekly digest.",
      });
    }

    const digestInput = entries
      .slice(0, 14)
      .map((entry, idx) => {
        const title = String(entry?.title || "Untitled").slice(0, 80);
        const date = String(entry?.date || "").slice(0, 40);
        const sentiment = entry?.analysis?.sentiment || "Reflective";
        const clarity = entry?.analysis?.clarityScore ?? "N/A";
        const themes = Array.isArray(entry?.analysis?.keyThemes)
          ? entry.analysis.keyThemes.join(", ")
          : "";
        const snippet = String(entry?.excerpt || entry?.lastMessage || "").slice(0, 500);
        const actions = Array.isArray(entry?.actions)
          ? entry.actions
              .map((a) => `${a.completed ? "[done]" : "[open]"} ${a.title}`)
              .join("; ")
          : "";

        return `Entry ${idx + 1} (${date}) — "${title}" | Sentiment: ${sentiment} | Clarity: ${clarity} | Themes: ${themes}\nReflection: ${snippet}\nActions: ${actions}`;
      })
      .join("\n\n");

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        headline: { type: Type.STRING },
        emotionalArc: { type: Type.STRING },
        wins: { type: Type.ARRAY, items: { type: Type.STRING } },
        recurringPatterns: { type: Type.ARRAY, items: { type: Type.STRING } },
        focusForNextWeek: { type: Type.STRING },
        reflectionPrompt: { type: Type.STRING },
      },
      required: [
        "headline",
        "emotionalArc",
        "wins",
        "recurringPatterns",
        "focusForNextWeek",
        "reflectionPrompt",
      ],
    };

    try {
      const result = await generateContentWithFallback({
        contents: [{ role: "user", parts: [{ text: digestInput }] }],
        systemInstruction:
          "You are MindFlow AI generating a compassionate, insightful weekly reflection digest across the user's recent journal entries. Ground every point strictly in the provided entries.",
        responseMimeType: "application/json",
        responseSchema,
      });

      const parsed = JSON.parse(result.text);
      return res.status(200).json({
        digest: {
          headline: String(parsed.headline || "Your Reflection Digest"),
          emotionalArc: String(parsed.emotionalArc || ""),
          wins: Array.isArray(parsed.wins) ? parsed.wins.slice(0, 4) : [],
          recurringPatterns: Array.isArray(parsed.recurringPatterns)
            ? parsed.recurringPatterns.slice(0, 4)
            : [],
          focusForNextWeek: String(parsed.focusForNextWeek || ""),
          reflectionPrompt: String(parsed.reflectionPrompt || ""),
        },
        model: result.modelUsed,
        simulated: result.simulated || false,
      });
    } catch {
      return res.status(200).json({
        digest: {
          headline: "Steady Progress Through Reflection",
          emotionalArc:
            "You consistently took time to pause, organize your thoughts, and turn open questions into concrete steps.",
          wins: [
            `Completed ${entries.length} reflection session${entries.length === 1 ? "" : "s"} in this period`,
            "Identified clear priorities instead of letting stress stay diffuse",
          ],
          recurringPatterns: [
            "Balancing immediate execution with intentional breathing room",
            "Gaining clarity by writing out trade-offs explicitly",
          ],
          focusForNextWeek:
            "Pick one unfinished SMART action from your recent sessions and block 20 focused minutes for it early in the week.",
          reflectionPrompt:
            "What drained your energy most this week, and what one boundary would protect it next week?",
        },
        model: "AI Reflection Fallback",
        simulated: true,
      });
    }
  } catch (error) {
    console.error("[Weekly Review] Failed:", error);
    return res.status(500).json({
      error: "Digest Failed",
      message: "Unable to generate weekly review.",
    });
  }
}

export {
  chatController,
  chatStreamController,
  summarizeSessionController,
  weeklyReviewController,
};
