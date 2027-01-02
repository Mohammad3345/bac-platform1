/**
 * طبقة الاتصال بـ Google Gemini **Native API** (بدون OpenAI SDK وبدون /v1beta/openai).
 *
 * POST {GEMINI_API_BASE}/models/{model}:generateContent?key={GEMINI_API_KEY}
 * الجسم: { systemInstruction, contents, generationConfig }
 * استخراج النص: data.candidates[0].content.parts[0].text
 *
 * - مهلة ٢٥ ثانية عبر AbortController.
 * - عند 429 / 500 / 503 / timeout (وأيضًا 502/504/network): إعادة محاولة واحدة بعد ثانيتين،
 *   ثم رسالة عربية آمنة «المساعد مشغول حاليًا، جرّب بعد قليل» بدون أي تفاصيل تقنية.
 * - عند رد JSON غير صالح: إعادة محاولة واحدة بدرجة حرارة أقل (0.2).
 */
import {
  AI_LOW_TEMPERATURE,
  AI_REQUEST_TIMEOUT_MS,
  AI_RETRY_DELAY_MS,
  AI_PROVIDER,
  BUSY_MESSAGE,
  GEMINI_API_BASE,
  PROVIDER_COOLDOWN_MS,
  getGemini,
  hasAiKey,
  type GeminiSettings,
} from "./config";
import { aiProviderStatus, nowIso } from "./db";
import type { AiFailureType, AiProviderStatus } from "./types";

/* ----------------------------- حالة التهدئة ----------------------------- */

const GLOBAL = globalThis as unknown as { __geminiCooldownUntil?: number };
let cooldownUntil: number = GLOBAL.__geminiCooldownUntil ?? 0;

function setMemoryCooldown(until: number): void {
  cooldownUntil = until;
  GLOBAL.__geminiCooldownUntil = until;
}

export function isCoolingDown(at: number = Date.now()): boolean {
  return cooldownUntil > at;
}

export function cooldownRemainingSeconds(): number {
  return Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
}

export function startCooldown(ms: number = PROVIDER_COOLDOWN_MS): number {
  const until = Date.now() + ms;
  setMemoryCooldown(until);
  return until;
}

export function clearCooldown(): void {
  setMemoryCooldown(0);
}

/* --------------------------- تصنيف الأخطاء --------------------------- */

type TaggedError = Error & { status?: number; code?: string };

function httpError(status: number, bodyText: string): TaggedError {
  const error = new Error(`gemini http ${status}`) as TaggedError;
  error.status = status;
  error.message = `gemini http ${status}: ${bodyText.slice(0, 300)}`;
  return error;
}

export function classifyError(error: unknown): { type: AiFailureType; status?: number; isQuota: boolean } {
  const err = error as { status?: number; name?: string; message?: string };
  const status = typeof err?.status === "number" ? err.status : undefined;
  const name = String(err?.name ?? "");
  const message = String(err?.message ?? "").toLowerCase();

  if (name.includes("Timeout") || name === "AbortError" || message.includes("timed out")) {
    return { type: "timeout", status, isQuota: false };
  }
  if (name.includes("EmptyResponse") || message.includes("blocked")) {
    return { type: "invalid_response", status, isQuota: false };
  }
  if (name.includes("Connection") || message.includes("network") || message.includes("fetch failed")) {
    return { type: "network_error", status, isQuota: false };
  }
  if (status === 429) return { type: "rate_limit", status, isQuota: true };
  if (status === 402) return { type: "quota", status, isQuota: true };
  if (status === 401 || status === 403) return { type: "unauthorized", status, isQuota: false };
  if (status && status >= 500) return { type: "server_error", status, isQuota: false };
  return { type: "unknown", status, isQuota: false };
}

/** الأخطاء التي تستحق إعادة محاولة واحدة بعد ثانيتين: 429 / 500 / 503 / مهلة / شبكة */
export function isRetryableError(type: AiFailureType, status?: number): boolean {
  if (type === "timeout" || type === "network_error") return true;
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) return true;
  return type === "server_error" || type === "rate_limit";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* --------------------------- سجل حالة المزود --------------------------- */

function emptyStatus(): AiProviderStatus {
  return {
    id: `provider_${AI_PROVIDER}`,
    provider: AI_PROVIDER,
    successCount: 0,
    failureCount: 0,
    quotaCount: 0,
    lastErrorType: null,
    lastErrorAt: null,
    lastSuccessAt: null,
    lastModel: null,
    cooldownUntil: null,
    updatedAt: nowIso(),
  };
}

export async function getProviderStatus(): Promise<AiProviderStatus> {
  const rows = await aiProviderStatus.all();
  const found = rows.find((row) => row.provider === AI_PROVIDER);
  if (!found) return emptyStatus();

  // مزامنة التهدئة المحفوظة في قاعدة البيانات مع الذاكرة
  if (found.cooldownUntil) {
    const until = new Date(found.cooldownUntil).getTime();
    if (until > Date.now() && until > cooldownUntil) setMemoryCooldown(until);
    if (until <= Date.now() && cooldownUntil <= Date.now()) setMemoryCooldown(0);
  }
  return found;
}

async function recordOutcome(outcome: {
  success: boolean;
  model: string;
  errorType?: AiFailureType;
  isQuota?: boolean;
  cooldownUntil?: number | null;
}): Promise<void> {
  try {
    const rows = await aiProviderStatus.all();
    const existing = rows.find((row) => row.provider === AI_PROVIDER) ?? emptyStatus();
    const stamp = nowIso();

    const patch: Partial<AiProviderStatus> = {
      successCount: existing.successCount + (outcome.success ? 1 : 0),
      failureCount: existing.failureCount + (outcome.success ? 0 : 1),
      quotaCount: existing.quotaCount + (!outcome.success && outcome.isQuota ? 1 : 0),
      lastErrorType: outcome.success ? existing.lastErrorType : outcome.errorType ?? "unknown",
      lastErrorAt: outcome.success ? existing.lastErrorAt : stamp,
      lastSuccessAt: outcome.success ? stamp : existing.lastSuccessAt,
      lastModel: outcome.success ? outcome.model : existing.lastModel,
      cooldownUntil:
        outcome.cooldownUntil != null
          ? new Date(outcome.cooldownUntil).toISOString()
          : existing.cooldownUntil,
      updatedAt: stamp,
    };

    if (existing.id && rows.some((row) => row.id === existing.id)) {
      await aiProviderStatus.update(existing.id, patch);
    } else {
      await aiProviderStatus.insert({ ...emptyStatus(), ...patch });
    }
  } catch (error) {
    console.error("[ai] تعذّر تحديث حالة المزود:", error);
  }
}

/* ------------------------------ الاستدعاء ------------------------------ */

export type AiTaskType = "chat" | "summary" | "exam" | "quick";

export type AttemptRecord = {
  provider: AiProviderIdLocal;
  model: string;
  success: boolean;
  errorType?: AiFailureType;
  status?: number;
  temperature?: number;
};

type AiProviderIdLocal = typeof AI_PROVIDER;

export type CallAiParams<T> = {
  system: string;
  user: string;
  temperature?: number;
  taskType: AiTaskType;
  /** مهمة JSON → نطلب responseMimeType: application/json ونعيد المحاولة عند رد غير صالح */
  json?: boolean;
  /** مُحلّل اختياري لمهام JSON — إن أعاد null نعيد المحاولة بدرجة حرارة أقل */
  parse?: (text: string) => T | null;
};

export type CallAiSuccess<T> = {
  ok: true;
  text: string;
  value: T;
  provider: typeof AI_PROVIDER;
  model: string;
  attempts: AttemptRecord[];
};

export type CallAiFailure = {
  ok: false;
  /** رسالة عربية آمنة للطالب بدون أي تفاصيل تقنية */
  text: string;
  attempts: AttemptRecord[];
  hasKey: boolean;
  errorType: AiFailureType;
};

/** استخراج النص من رد Gemini Native API */
function extractText(data: unknown): string {
  const candidate = (data as { candidates?: { content?: { parts?: { text?: string }[] } }[] })
    ?.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  return parts
    .map((part) => part?.text ?? "")
    .join("")
    .trim();
}

type GenerateOptions = { json?: boolean };

/** طلب واحد إلى Gemini Native API مع مهلة ٢٥ ثانية */
async function requestGenerateContent(
  gemini: GeminiSettings,
  params: CallAiParams<unknown>,
  temperature: number,
  options: GenerateOptions,
): Promise<string> {
  const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(gemini.model)}:generateContent?key=${encodeURIComponent(gemini.apiKey)}`;

  const generationConfig: Record<string, unknown> = {
    temperature,
    maxOutputTokens: 4096,
  };
  if (options.json) generationConfig.responseMimeType = "application/json";

  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: params.system }] },
    contents: [{ role: "user", parts: [{ text: params.user }] }],
    generationConfig,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: controller.signal,
      cache: "no-store",
    });

    const raw = await response.text();
    if (!response.ok) throw httpError(response.status, raw);

    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      throw Object.assign(new Error("invalid json envelope"), { name: "EmptyResponse" });
    }

    const text = extractText(data);
    if (!text) {
      throw Object.assign(new Error("empty or blocked response"), { name: "EmptyResponse" });
    }
    return text;
  } catch (error) {
    if (controller.signal.aborted) {
      throw Object.assign(new Error("request timed out"), { name: "TimeoutError" });
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * الدالة الموحّدة لاستدعاء Google Gemini Native API.
 * - مهلة ٢٥ ثانية لكل طلب (AbortController).
 * - عند 429/500/503/timeout/network: إعادة محاولة واحدة بعد ثانيتين.
 * - عند رد غير صالح لمهام JSON: إعادة محاولة واحدة بدرجة حرارة 0.2.
 * - عند فشل كل المحاولات: «المساعد مشغول حاليًا، جرّب بعد قليل».
 */
export async function callAI<T = string>(
  params: CallAiParams<T>,
): Promise<CallAiSuccess<T> | CallAiFailure> {
  const attempts: AttemptRecord[] = [];
  const gemini = getGemini();
  const wantsJson = Boolean(params.json || params.parse);

  if (!hasAiKey() || gemini.apiKey.length === 0) {
    return {
      ok: false,
      text: BUSY_MESSAGE,
      attempts,
      hasKey: false,
      errorType: "no_key",
    };
  }

  if (isCoolingDown()) {
    return {
      ok: false,
      text: BUSY_MESSAGE,
      attempts: [
        { provider: AI_PROVIDER, model: gemini.model, success: false, errorType: "cooldown" },
      ],
      hasKey: true,
      errorType: "cooldown",
    };
  }

  const baseTemperature = params.temperature ?? 0.5;
  let temperature = baseTemperature;
  let requestRetryUsed = false;
  let lowTempRetryUsed = false;
  let lastErrorType: AiFailureType = "unknown";
  let quotaFailure = false;

  const maxAttempts = 5; // سقف أمان داخلي (طلب + إعادة + إعادة بدرجة حرارة أقل)

  for (let attemptIndex = 0; attemptIndex < maxAttempts; attemptIndex += 1) {
    try {
      const text = await requestGenerateContent(gemini, params, temperature, { json: wantsJson });

      if (params.parse) {
        const parsed = params.parse(text);
        if (parsed === null) {
          attempts.push({
            provider: AI_PROVIDER,
            model: gemini.model,
            success: false,
            errorType: "invalid_response",
            temperature,
          });
          lastErrorType = "invalid_response";
          if (!lowTempRetryUsed) {
            // إعادة المحاولة مرة واحدة بدرجة حرارة أقل لتحسين الالتزام بصيغة JSON
            lowTempRetryUsed = true;
            temperature = AI_LOW_TEMPERATURE;
            continue;
          }
          break;
        }

        attempts.push({
          provider: AI_PROVIDER,
          model: gemini.model,
          success: true,
          temperature,
        });
        clearCooldown();
        await recordOutcome({ success: true, model: gemini.model });
        return {
          ok: true,
          text,
          value: parsed,
          provider: AI_PROVIDER,
          model: gemini.model,
          attempts,
        };
      }

      attempts.push({ provider: AI_PROVIDER, model: gemini.model, success: true, temperature });
      clearCooldown();
      await recordOutcome({ success: true, model: gemini.model });
      return {
        ok: true,
        text,
        value: text as unknown as T,
        provider: AI_PROVIDER,
        model: gemini.model,
        attempts,
      };
    } catch (error) {
      const { type, status, isQuota } = classifyError(error);
      lastErrorType = type;
      quotaFailure = quotaFailure || isQuota;
      attempts.push({
        provider: AI_PROVIDER,
        model: gemini.model,
        success: false,
        errorType: type,
        status,
        temperature,
      });

      if (isRetryableError(type, status) && !requestRetryUsed) {
        requestRetryUsed = true;
        await sleep(AI_RETRY_DELAY_MS);
        continue;
      }
      break;
    }
  }

  // فشل نهائي → تهدئة قصيرة إن كان السبب نفاد الحصة/تجاوز الحد
  const until = quotaFailure ? startCooldown() : null;
  await recordOutcome({
    success: false,
    model: gemini.model,
    errorType: lastErrorType,
    isQuota: quotaFailure,
    cooldownUntil: until,
  });

  return {
    ok: false,
    text: BUSY_MESSAGE,
    attempts,
    hasKey: true,
    errorType: lastErrorType,
  };
}

/* ---------------------- ملخص جاهز للوحة الأدمن ---------------------- */

export type GeminiSummary = {
  label: string;
  model: string;
  endpoint: string;
  hasKey: boolean;
  successCount: number;
  failureCount: number;
  quotaCount: number;
  lastErrorType: AiFailureType | null;
  lastErrorAt: string | null;
  lastSuccessAt: string | null;
  lastModel: string | null;
  cooldownSeconds: number;
};

export async function geminiSummary(): Promise<GeminiSummary> {
  const status = await getProviderStatus();
  const dbCooldown = status.cooldownUntil ? new Date(status.cooldownUntil).getTime() : 0;
  const until = Math.max(dbCooldown, cooldownUntil);
  const gemini = getGemini();

  return {
    label: gemini.label,
    model: gemini.model,
    endpoint: gemini.endpoint,
    hasKey: gemini.apiKey.length > 0,
    successCount: status.successCount,
    failureCount: status.failureCount,
    quotaCount: status.quotaCount,
    lastErrorType: status.lastErrorType,
    lastErrorAt: status.lastErrorAt,
    lastSuccessAt: status.lastSuccessAt,
    lastModel: status.lastModel,
    cooldownSeconds: Math.max(0, Math.ceil((until - Date.now()) / 1000)),
  };
}
