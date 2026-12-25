import dotenv from "dotenv";

dotenv.config();

function readPositiveInteger(name, fallback, maximum) {
  const value = process.env[name];
  if (value === undefined || value === "") return fallback;

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new Error(`${name} must be a positive integer no greater than ${maximum}.`);
  }
  return parsed;
}

function readClientOrigins() {
  const origins = (process.env.CLIENT_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  for (const origin of origins) {
    let parsedOrigin;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      throw new Error("CLIENT_ORIGINS must contain comma-separated HTTP or HTTPS origins.");
    }
    if (!["http:", "https:"].includes(parsedOrigin.protocol) || parsedOrigin.origin !== origin) {
      throw new Error("CLIENT_ORIGINS must contain origins only, without paths or trailing slashes.");
    }
  }

  return origins;
}

export const port = readPositiveInteger("PORT", 5001, 65535);
export const requestTimeoutMs = readPositiveInteger(
  "REQUEST_TIMEOUT_MS",
  180_000,
  300_000,
);
export const mongoServerSelectionTimeoutMs = readPositiveInteger(
  "MONGODB_SERVER_SELECTION_TIMEOUT_MS",
  5_000,
  60_000,
);
export const mongoUri = process.env.MONGODB_URI?.trim() || "";
export const clientOrigins = readClientOrigins();
export const evaluationProvider = process.env.EVALUATION_PROVIDER?.trim() || "gemini";
if (!["gemini", "heuristic_demo"].includes(evaluationProvider)) {
  throw new Error("EVALUATION_PROVIDER must be 'gemini' or 'heuristic_demo'.");
}
export const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || "";
export const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
export const geminiRequestTimeoutMs = readPositiveInteger(
  "GEMINI_REQUEST_TIMEOUT_MS",
  20_000,
  120_000,
);
