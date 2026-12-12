/**
 * Reads a prescription (photo or PDF) using either Gemini Vision (when
 * GEMINI_API_KEY is set) or an open-source vision model running locally
 * through Ollama.
 *
 * Settings (all optional):
 *   PRESCRIPTION_PROVIDER        "auto" (default), "gemini", or "ollama"
 *   GEMINI_API_KEY               enables fast cloud vision (e.g. on Render)
 *   PRESCRIPTION_GEMINI_MODEL    default GEMINI_FAST_MODEL or gemini-3.5-flash-lite
 *   OLLAMA_URL                   default http://127.0.0.1:11434
 *   PRESCRIPTION_MODEL           default qwen3-vl:8b-instruct (Apache 2.0)
 *   PRESCRIPTION_TIMEOUT_MS      default 240000
 *   PRESCRIPTION_MAX_IMAGE_SIDE  default 1600
 */

// The "instruct" variant answers directly. The plain qwen3-vl:8b tag is the
// "thinking" variant: it can spend minutes reasoning before it answers.
const DEFAULT_OLLAMA_MODEL = "qwen3-vl:8b-instruct";
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const MAX_PDF_PAGES = 3;
// Longest side of the image sent to Ollama. Larger photos are shrunk:
// more pixels make the local model slower without reading more.
const DEFAULT_MAX_IMAGE_SIDE = 1600;
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

const KIND_TO_MIME = {
  pdf: "application/pdf",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const readEnv = (name, fallback = "") => (process.env[name] || "").trim() || fallback;

// A placeholder copied from .env.example ("your_gemini_api_key") counts as unset.
const readGeminiKey = () => {
  const value = readEnv("GEMINI_API_KEY");
  return value && !/^your_/i.test(value) ? value : "";
};

export const getScannerSettings = () => {
  const providerPref = readEnv("PRESCRIPTION_PROVIDER", "auto").toLowerCase();
  const geminiKey = readGeminiKey();
  const ollamaModel = readEnv("PRESCRIPTION_MODEL", DEFAULT_OLLAMA_MODEL);
  const geminiModel = readEnv("PRESCRIPTION_GEMINI_MODEL", readEnv("GEMINI_FAST_MODEL", DEFAULT_GEMINI_MODEL));
  const useGemini = providerPref === "gemini" || (providerPref !== "ollama" && Boolean(geminiKey));
  return {
    provider: providerPref === "gemini" || providerPref === "ollama" ? providerPref : "auto",
    url: readEnv("OLLAMA_URL", "http://127.0.0.1:11434").replace(/\/+$/, ""),
    model: useGemini ? geminiModel : ollamaModel,
    ollamaModel,
    geminiModel,
    geminiConfigured: Boolean(geminiKey),
    timeoutMs: Number(readEnv("PRESCRIPTION_TIMEOUT_MS", "240000")) || 240000,
    maxImageSide: Number(readEnv("PRESCRIPTION_MAX_IMAGE_SIDE", String(DEFAULT_MAX_IMAGE_SIDE))) || DEFAULT_MAX_IMAGE_SIDE,
  };
};

/** A scanner problem with a message that is safe to show the user. */
export class ScannerError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

// What the model must return. Both Ollama and Gemini constrain the answer to
// this schema. Only what is WRITTEN is asked for; dose times and the duration
// in days are worked out from it in utils/prescriptionParser.js.
const EXTRACTION_SCHEMA = {
  type: "object",
  properties: {
    is_prescription: { type: "boolean" },
    doctor_name: { type: "string" },
    medicines: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          strength: { type: "string" },
          dose: { type: "string" },
          frequency_text: { type: "string" },
          food: { type: "string" },
          duration_text: { type: "string" },
          as_needed: { type: "boolean" },
          hard_to_read: { type: "boolean" },
        },
        required: ["name", "strength", "dose", "frequency_text", "food", "duration_text", "as_needed", "hard_to_read"],
      },
    },
    notes: { type: "string" },
  },
  required: ["is_prescription", "doctor_name", "medicines", "notes"],
};

const GEMINI_SCHEMA = {
  type: "OBJECT",
  properties: {
    is_prescription: { type: "BOOLEAN" },
    doctor_name: { type: "STRING" },
    medicines: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          strength: { type: "STRING" },
          dose: { type: "STRING" },
          frequency_text: { type: "STRING" },
          food: { type: "STRING" },
          duration_text: { type: "STRING" },
          as_needed: { type: "BOOLEAN" },
          hard_to_read: { type: "BOOLEAN" },
        },
        required: ["name", "strength", "dose", "frequency_text", "food", "duration_text", "as_needed", "hard_to_read"],
      },
    },
    notes: { type: "STRING" },
  },
  required: ["is_prescription", "doctor_name", "medicines", "notes"],
};

const PROMPT = `You read doctors' prescriptions, printed or handwritten.
List every prescribed medicine. Copy exactly what is written, do not explain:
- name: the medicine name as written, including "Tab", "Cap" or "Syp" in front of it.
- strength: such as "500 mg". Empty if not written.
- dose: amount per time, such as "1 tablet", "10 ml". Empty if not written.
- frequency_text: exactly as written, such as "1-0-1", "BD", "TDS", "OD", "HS", "twice a day", "SOS".
- food: "before food", "after food", "before breakfast" or empty.
- duration_text: as written, such as "x 5 days". Empty if not written.
- as_needed: true only for SOS / PRN / "when needed".
- hard_to_read: true only if you had to guess letters or numbers of this medicine; false when it is clearly legible.
Never invent a medicine or a value. If it is not a prescription, set is_prescription to false with an empty list.
doctor_name: the printed doctor's name, or empty. notes: general advice, or empty.`;

/** A photo -> JPEG, shrunk so its longest side is at most maxImageSide (for Ollama). */
async function normalizeImage(buffer, canvasMod) {
  const { createCanvas, loadImage } = canvasMod;
  let image;
  try {
    image = await loadImage(buffer);
  } catch {
    throw new ScannerError("The image could not be opened. Please upload a clear JPG or PNG photo.", 400);
  }
  try {
    const { maxImageSide } = getScannerSettings();
    const scale = Math.min(1, maxImageSide / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff"; // transparent PNGs get a white page
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    return canvas.toBuffer("image/jpeg", 90);
  } catch {
    throw new ScannerError("The image could not be processed. Please upload a clear JPG or PNG photo.", 400);
  }
}

/** A PDF -> its first pages as JPEG images (for Ollama). */
async function pdfToImages(buffer, canvasMod, pdfMod) {
  let document;
  try {
    // isEvalSupported: false - a PDF can never run code while it is drawn.
    document = await pdfMod.pdf(buffer, { scale: 2, docInitParams: { isEvalSupported: false } });
  } catch {
    throw new ScannerError("The PDF could not be opened. It may be damaged or password protected.", 400);
  }
  const images = [];
  try {
    for await (const page of document) {
      images.push(await normalizeImage(page, canvasMod));
      if (images.length >= MAX_PDF_PAGES) break;
    }
  } catch (err) {
    if (err instanceof ScannerError) throw err;
    throw new ScannerError("The PDF pages could not be rendered. Please try uploading a photo instead.", 400);
  } finally {
    await document.destroy?.();
  }
  if (images.length === 0) throw new ScannerError("The PDF has no pages.", 400);
  return images;
}

/** Prepares JPEG page buffers only when Ollama needs to run. */
async function prepareOllamaImages(buffer, kind) {
  let canvasMod;
  let pdfMod;
  try {
    canvasMod = await import("@napi-rs/canvas");
    if (kind === "pdf") pdfMod = await import("pdf-to-img");
  } catch (err) {
    console.error("[Prescription] Image/PDF renderer failed to load:", err.message);
    throw new ScannerError("Prescription image rendering is unavailable on this server.", 503);
  }
  return kind === "pdf" ? pdfToImages(buffer, canvasMod, pdfMod) : [await normalizeImage(buffer, canvasMod)];
}

/** Calls Gemini Vision API directly with the uploaded photo or PDF. Returns { extraction, model }. */
async function askGemini(buffer, kind) {
  const apiKey = readGeminiKey();
  if (!apiKey) {
    throw new ScannerError("GEMINI_API_KEY is not configured for prescription scanning.", 503);
  }
  const mimeType = KIND_TO_MIME[kind];
  if (!mimeType) {
    throw new ScannerError("Unsupported prescription file format.", 400);
  }
  const { geminiModel, timeoutMs } = getScannerSettings();
  let response;
  try {
    response = await fetch(`${GEMINI_API_BASE}/${encodeURIComponent(geminiModel)}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: PROMPT },
              { inlineData: { mimeType, data: buffer.toString("base64") } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 2500,
          responseMimeType: "application/json",
          responseSchema: GEMINI_SCHEMA,
        },
      }),
    });
  } catch (err) {
    if (err.name === "TimeoutError") {
      throw new ScannerError("Reading the prescription took too long. Please try a smaller or clearer photo.", 504);
    }
    console.error("[Prescription] Gemini service is not reachable:", err.message);
    throw new ScannerError("Could not reach the prescription reader service.", 503);
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error(`[Prescription] Gemini answered ${response.status}:`, detail.slice(0, 300));
    if (response.status === 429) {
      throw new ScannerError("The prescription reader is busy right now. Please try again in a moment.", 429);
    }
    if (response.status === 401 || response.status === 403) {
      throw new ScannerError("The Gemini API key could not be used for prescription scanning.", 502);
    }
    throw new ScannerError("The prescription reader failed. Please try again.");
  }

  const body = await response.json();
  const candidate = body?.candidates?.[0];
  if (candidate?.finishReason === "MAX_TOKENS") {
    console.error(`[Prescription] ${geminiModel} hit maxOutputTokens.`);
    throw new ScannerError("The prescription reader could not finish. Please try again or use a clearer photo.");
  }
  const text = (candidate?.content?.parts || []).map((p) => p?.text || "").join("");
  try {
    return { extraction: JSON.parse(text), model: geminiModel };
  } catch {
    throw new ScannerError("The prescription could not be read. Please try a clearer photo.");
  }
}

/** Calls the local Ollama model. Returns { extraction, model }. */
async function askOllama(buffer, kind) {
  const images = await prepareOllamaImages(buffer, kind);
  const { url, ollamaModel, timeoutMs } = getScannerSettings();
  let response;
  try {
    response = await fetch(`${url}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model: ollamaModel,
        stream: false,
        // Answer directly: step-by-step "thinking" makes a scan several times slower.
        think: false,
        format: EXTRACTION_SCHEMA,
        options: { temperature: 0, num_predict: 2500 },
        messages: [{ role: "user", content: PROMPT, images: images.map((img) => img.toString("base64")) }],
      }),
    });
  } catch (err) {
    if (err.name === "TimeoutError") {
      throw new ScannerError("Reading the prescription took too long. Please try a smaller or clearer photo.", 504);
    }
    console.error("[Prescription] The model service is not reachable:", err.message);
    throw new ScannerError("The prescription reader is not running. Start Ollama and try again.", 503);
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error(`[Prescription] Model service answered ${response.status}:`, detail.slice(0, 300));
    if (response.status === 404) {
      throw new ScannerError(`The model ${ollamaModel} is not installed. Run: ollama pull ${ollamaModel}`, 503);
    }
    throw new ScannerError("The prescription reader failed. Please try again.");
  }

  const body = await response.json();
  if (body?.done_reason === "length") {
    console.error(`[Prescription] ${ollamaModel} ran out of answer length (${body.eval_count} tokens).`);
    throw new ScannerError("The prescription reader could not finish. Please try again or use a clearer photo.");
  }
  try {
    return { extraction: JSON.parse(body?.message?.content || ""), model: ollamaModel };
  } catch {
    throw new ScannerError("The prescription could not be read. Please try a clearer photo.");
  }
}

/**
 * Reads an uploaded prescription and returns `{ extraction, model }`.
 * In "auto" mode, uses Gemini Vision when GEMINI_API_KEY is configured and
 * falls back to local Ollama if Gemini fails.
 *
 * @param {Buffer} buffer - the uploaded file
 * @param {"pdf"|"jpeg"|"png"|"webp"} kind - from the upload check
 * @returns {Promise<{extraction: object, model: string}>}
 */
export async function scanPrescriptionWithMeta(buffer, kind) {
  const { provider, geminiConfigured } = getScannerSettings();

  if (provider === "gemini") return askGemini(buffer, kind);
  if (provider === "ollama") return askOllama(buffer, kind);

  if (geminiConfigured) {
    try {
      return await askGemini(buffer, kind);
    } catch (geminiErr) {
      console.warn("[Prescription] Gemini scan failed, trying local Ollama fallback:", geminiErr.message);
      try {
        return await askOllama(buffer, kind);
      } catch {
        throw geminiErr;
      }
    }
  }

  return askOllama(buffer, kind);
}

/**
 * @param {Buffer} buffer - the uploaded file
 * @param {"pdf"|"jpeg"|"png"|"webp"} kind - from the upload check
 * @returns {Promise<object>} the model's extraction (see EXTRACTION_SCHEMA)
 */
export async function scanPrescription(buffer, kind) {
  const { extraction } = await scanPrescriptionWithMeta(buffer, kind);
  return extraction;
}
