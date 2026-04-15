import dotenv from "dotenv";

dotenv.config();

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function loadConfig(argv = process.argv.slice(2)) {
  const exam = requireEnv("CBSE_EXAM");
  if (!["10", "12"].includes(exam)) {
    throw new Error("CBSE_EXAM must be 10 or 12");
  }

  const notifyMethods = (process.env.NOTIFY_METHOD || "osascript")
    .split(",")
    .map((method) => method.trim())
    .filter(Boolean);
  const captchaProvider = (process.env.CAPTCHA_PROVIDER || "tesseract").trim();
  const smtpSecure =
    (process.env.SMTP_SECURE || process.env.SMTP_SSL || "false").trim().toLowerCase() === "true";
  const smtpRequireTls =
    (process.env.SMTP_TLS || "false").trim().toLowerCase() === "true";

  return {
    exam,
    rollNumber: requireEnv("CBSE_ROLL_NUMBER"),
    schoolNumber: requireEnv("CBSE_SCHOOL_NUMBER"),
    admitCardId: requireEnv("CBSE_ADMIT_CARD_ID"),
    dob: normalizeDob(requireEnv("CBSE_DOB")),
    headless: (process.env.HEADLESS || "true").trim().toLowerCase() !== "false",
    intervalSeconds: parsePositiveInt(process.env.CHECK_INTERVAL_SECONDS, 300),
    maxAttempts: parsePositiveInt(process.env.MAX_ATTEMPTS, 0),
    once: argv.includes("--once"),
    captchaProvider,
    notifyMethods,
    notifyWebhookUrl: process.env.NOTIFY_WEBHOOK_URL?.trim() || "",
    notifyEmailTo: process.env.NOTIFY_EMAIL_TO?.trim() || "",
    smtpHost: process.env.SMTP_HOST?.trim() || "",
    smtpPort: parsePositiveInt(process.env.SMTP_PORT, 587),
    smtpSecure,
    smtpRequireTls,
    smtpUser: process.env.SMTP_USER?.trim() || "",
    smtpPass: process.env.SMTP_PASS?.trim() || "",
    smtpFrom: process.env.SMTP_FROM?.trim() || "",
    ollamaBaseUrl: (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").trim(),
    ollamaModel: (process.env.OLLAMA_MODEL || "gemma3").trim(),
    visionBaseUrl: process.env.VISION_BASE_URL?.trim() || "",
    visionModel: process.env.VISION_MODEL?.trim() || "",
    visionApiKey: process.env.VISION_API_KEY?.trim() || "",
    resultPageUrl: process.env.CBSE_RESULT_PAGE_URL?.trim() || "",
    artifactsDir: new URL("../artifacts/", import.meta.url),
    saveLiveSnapshot: (process.env.SAVE_LIVE_SNAPSHOT || "true").trim().toLowerCase() !== "false",
    stateFile: new URL("../artifacts/notification-state.json", import.meta.url),
    browserProfileDir: new URL("../artifacts/browser-profile/", import.meta.url),
    archiveSnapshotMinutes: parsePositiveInt(process.env.ARCHIVE_SNAPSHOT_MINUTES, 10)
  };
}

function normalizeDob(value) {
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{2})[./-](\d{2})[./-](\d{4})$/);
  if (match) {
    return `${match[1]}/${match[2]}/${match[3]}`;
  }
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
    throw new Error("CBSE_DOB must look like DD/MM/YYYY, DD.MM.YYYY, or DD-MM-YYYY");
  }
  return trimmed;
}
