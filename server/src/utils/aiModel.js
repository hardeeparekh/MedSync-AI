/**
 * One place that decides which AI service the site talks to.
 *
 * Provider:
 *   AI_PROVIDER=gemini | groq   picks one explicitly.
 *   Without it: Gemini when GEMINI_API_KEY is set, otherwise Groq.
 *
 * Models (both providers have a free plan for these):
 *   "main" - chat answers and report analysis
 *   "fast" - short jobs: conversation summaries and translation
 *   Override with GEMINI_MODEL / GEMINI_FAST_MODEL or GROQ_MODEL / GROQ_FAST_MODEL.
 *
 * Nothing here reads the environment when the file is loaded, so it does not
 * matter whether dotenv has run yet.
 */
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatGroq } from "@langchain/groq";

const DEFAULT_MODELS = {
  gemini: { main: "gemini-3.5-flash-lite", fast: "gemini-3.5-flash-lite" },
  groq: { main: "openai/gpt-oss-120b", fast: "openai/gpt-oss-20b" },
};

const MODEL_ENV = {
  gemini: { main: "GEMINI_MODEL", fast: "GEMINI_FAST_MODEL" },
  groq: { main: "GROQ_MODEL", fast: "GROQ_FAST_MODEL" },
};

const KEY_ENV = { gemini: "GEMINI_API_KEY", groq: "GROQ_API_KEY" };

const readEnv = (name) => (process.env[name] || "").trim();

// A key copied from an example file ("your_gemini_api_key") counts as not set.
const readKey = (name) => {
  const value = readEnv(name);
  return /^your_/i.test(value) ? "" : value;
};

/** "gemini" or "groq". */
export function getAiProvider() {
  const requested = readEnv("AI_PROVIDER").toLowerCase();
  if (requested === "gemini" || requested === "groq") return requested;
  return readKey(KEY_ENV.gemini) ? "gemini" : "groq";
}

/** Name of the environment variable that holds the active provider's key. */
export function getAiKeyName() {
  return KEY_ENV[getAiProvider()];
}

/** True when the active provider has a key. */
export function isAiConfigured() {
  return Boolean(readKey(getAiKeyName()));
}

/** The model id used for a tier ("main" or "fast"). */
export function getModelName(tier = "main") {
  const provider = getAiProvider();
  const kind = tier === "fast" ? "fast" : "main";
  return readEnv(MODEL_ENV[provider][kind]) || DEFAULT_MODELS[provider][kind];
}

/**
 * A LangChain chat model for the active provider.
 * Throws when the provider's key is missing, the same as creating the
 * provider's model directly.
 */
export function createChatModel(tier = "main") {
  const provider = getAiProvider();
  const options = {
    model: getModelName(tier),
    temperature: 0,
    maxRetries: 2,
    apiKey: readKey(KEY_ENV[provider]) || undefined,
  };
  return provider === "gemini" ? new ChatGoogleGenerativeAI(options) : new ChatGroq(options);
}

/**
 * The text of a chat model reply. Some providers return a list of parts
 * instead of one string.
 */
export function messageText(message) {
  const content = message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part?.text || ""))
      .join("");
  }
  return "";
}
