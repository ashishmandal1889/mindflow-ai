import { GoogleGenAI, Type } from "@google/genai";
import { getGeminiApiKey } from "./secretService.js";

const FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.1-flash-lite",
];

const RECOVERABLE_STATUS_CODES = [408, 500, 502, 503, 504];

const NETWORK_ERROR_CODES = [
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "ENETUNREACH",
  "ENOTFOUND",
];

const REQUEST_TIMEOUT = 25000;
const MAX_ATTEMPTS = 2;

/* Create a delay between retry attempts */
function sleep(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

/* Determine whether an error is caused by a network failure */
function isNetworkError(error) {
  const message = error?.message?.toLowerCase() || "";
  const code = error?.code;

  return (
    NETWORK_ERROR_CODES.includes(code) ||
    message.includes("fetch failed") ||
    message.includes("network") ||
    message.includes("socket") ||
    message.includes("connection reset") ||
    message.includes("connection refused") ||
    message.includes("timed out") ||
    message.includes("timeout")
  );
}

/* Get the HTTP status code from an AI error */
function getErrorStatus(error) {
  return (
    error?.status ||
    error?.statusCode ||
    error?.response?.status ||
    null
  );
}

/* Determine whether an error should be retried */
function isRecoverableError(error) {
  const status = getErrorStatus(error);
  return isNetworkError(error) || RECOVERABLE_STATUS_CODES.includes(status);
}

/* Log Gemini request failures without exposing secrets */
function logGeminiError(model, attempt, error) {
  console.warn(`[AI Service] Model ${model} attempt ${attempt} failed.`);
  console.warn("[AI Service] Error message:", error?.message || "Unknown error");
  console.warn("[AI Service] Error code:", error?.code || "N/A");
  console.warn(
    "[AI Service] Error status:",
    getErrorStatus(error) || "N/A"
  );
}

/* Build generation config safely */
function buildGenerationConfig({
  systemInstruction,
  responseMimeType,
  responseSchema,
  temperature,
}) {
  const config = {
    httpOptions: {
      timeout: REQUEST_TIMEOUT,
    },
  };

  if (systemInstruction) {
    config.systemInstruction = systemInstruction;
  }

  if (responseMimeType) {
    config.responseMimeType = responseMimeType;
  }

  if (responseSchema) {
    config.responseSchema = responseSchema;
  }

  if (typeof temperature === "number") {
    config.temperature = temperature;
  }

  return config;
}

/* Generate AI content with retry, multi-model fallback, and local fallback */
async function generateContentWithFallback({
  contents,
  systemInstruction,
  responseMimeType,
  responseSchema,
  temperature,
}) {
  const apiKey = await getGeminiApiKey();

  if (!apiKey) {
    console.warn(
      "[AI Service] Gemini API key is unavailable. Using local fallback."
    );

    return {
      text: generateLocalFallback(contents),
      modelUsed: "AI Reflection Fallback",
      simulated: true,
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const config = buildGenerationConfig({
    systemInstruction,
    responseMimeType,
    responseSchema,
    temperature,
  });

  for (const model of FALLBACK_MODELS) {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        console.log(
          `[AI Service] Requesting model: ${model} (attempt ${attempt}/${MAX_ATTEMPTS})`
        );

        const response = await ai.models.generateContent({
          model,
          contents,
          config,
        });

        const text =
          typeof response?.text === "string" ? response.text.trim() : "";

        if (!text) {
          throw new Error("Gemini returned an empty response.");
        }

        console.log(`[AI Service] Model ${model} succeeded.`);

        return {
          text,
          modelUsed: model,
          simulated: false,
        };
      } catch (error) {
        logGeminiError(model, attempt, error);
        const status = getErrorStatus(error);

        if (status === 404 || status === 429 || status === 400) {
          console.warn(
            `[AI Service] Model ${model} returned ${status}. Trying next fallback model.`
          );
          break;
        }

        const shouldRetry = isRecoverableError(error);

        if (shouldRetry && attempt < MAX_ATTEMPTS) {
          const delay =
            800 * 2 ** (attempt - 1) + Math.floor(Math.random() * 400);
          console.warn(
            `[AI Service] Temporary failure. Retrying in ${delay}ms...`
          );
          await sleep(delay);
          continue;
        }

        break;
      }
    }
  }

  console.warn(
    "[AI Service] All Gemini requests failed. Using local fallback."
  );

  return {
    text: generateLocalFallback(contents),
    modelUsed: "AI Reflection Fallback",
    simulated: true,
  };
}

/* Stream AI content with retry, multi-model fallback, and local fallback */
async function generateContentStreamWithFallback({
  contents,
  systemInstruction,
  temperature,
  onChunk,
  signal,
}) {
  const apiKey = await getGeminiApiKey();

  if (!apiKey) {
    const fallbackText = generateLocalFallback(contents);
    await emitSimulatedStream(fallbackText, onChunk, signal);
    return {
      text: fallbackText,
      modelUsed: "AI Reflection Fallback",
      simulated: true,
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const config = buildGenerationConfig({
    systemInstruction,
    temperature,
  });

  for (const model of FALLBACK_MODELS) {
    let emittedAny = false;
    let fullText = "";

    try {
      console.log(`[AI Service] Streaming model: ${model}`);

      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config,
      });

      for await (const chunk of stream) {
        if (signal?.aborted) {
          break;
        }

        const delta = typeof chunk?.text === "string" ? chunk.text : "";
        if (delta) {
          emittedAny = true;
          fullText += delta;
          if (typeof onChunk === "function") {
            onChunk(delta);
          }
        }
      }

      const trimmed = fullText.trim();
      if (!trimmed && !signal?.aborted) {
        throw new Error("Gemini returned an empty stream.");
      }

      return {
        text: trimmed,
        modelUsed: model,
        simulated: false,
      };
    } catch (error) {
      logGeminiError(model, 1, error);

      if (emittedAny) {
        throw error;
      }
    }
  }

  const fallbackText = generateLocalFallback(contents);
  await emitSimulatedStream(fallbackText, onChunk, signal);
  return {
    text: fallbackText,
    modelUsed: "AI Reflection Fallback",
    simulated: true,
  };
}

/* Stream fallback text smoothly in small chunks */
async function emitSimulatedStream(text, onChunk, signal) {
  const words = text.split(/(\s+)/);
  for (let i = 0; i < words.length; i += 3) {
    if (signal?.aborted) {
      return;
    }
    const piece = words.slice(i, i + 3).join("");
    if (piece && typeof onChunk === "function") {
      onChunk(piece);
    }
    await sleep(25);
  }
}

/* Generate a safe response when Gemini is unavailable */
function generateLocalFallback(contents) {
  const lastUserMessage = [...(contents || [])]
    .reverse()
    .find((entry) => entry?.role === "user" && Array.isArray(entry?.parts));

  const text = lastUserMessage?.parts
    ?.map((part) => part?.text || "")
    .join(" ")
    .trim();

  if (!text) {
    return "How can I help you today?";
  }

  return "The AI model is temporarily unavailable right now. Please try again in a moment.";
}

export {
  generateContentWithFallback,
  generateContentStreamWithFallback,
  FALLBACK_MODELS,
  Type,
};
