import OpenAI from "openai";
import {
  AI_LOW_TEMPERATURE,
  AI_REQUEST_TIMEOUT_MS,
  AI_RETRY_DELAY_MS,
  AI_PROVIDER,
  BUSY_MESSAGE,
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

export function classifyError(error: unknown): { type: AiFailureType; status?: number; isQuota: boolean } {
  const err = error as { status?: number; code?: string; name?: string; message?: string };
  const status = typeof err?.status === "number" ? err.status : undefined;
  const name = String(err?.name ?? "");
  const code = String(err?.code ?? "").toLowerCase();
  const message = String(err?.message ?? "").toLowerCase();

  if (name.includes("Timeout") || code.includes("timeout") || message.includes("timed out")) {
    return { type: "timeout", status, isQuota: false };
  }
  if (name.includes("Connection") || code.includes("econn") || message.includes("network")) {
    return { type: "network_error", status, isQuota: false };
  }
  if (status === 429) return { type: "rate_limit", status, isQuota: true };
  if (status === 402) return { type: "quota", status, isQuota: true };
  if (status === 401 || status === 403) return { type: "unauthorized", status, isQuota: false };
  if (status && status >= 500) return { type: "server_error", status, isQuota: false };
  return { type: "unknown", status, isQuota: false };
}

/** الأخطاء التي تستحق إعادة محاولة واحدة بعد ثانيتين */
export function isRetryableError(type: AiFailureType, status?: number): boolean {
  if (type === "timeout" || type === "network_error") return true;
  if (status === 429 || status === 402 || status === 401 || status === 500 || status === 503) return true;
  return type === "server_error" || type === "rate_limit" || type === "quota";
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

type AiProviderIdLocal = "gemini";

export type CallAiParams<T> = {
  system: string;
  user: string;
  temperature?: number;
  taskType: AiTaskType;
  /** مُحلّل اختياري لمهام JSON — إن أعاد null نعيد المحاولة بدرجة حرارة أقل */
  parse?: (text: string) => T | null;
};

export type CallAiSuccess<T> = {
  ok: true;
  text: string;
  value: T;
  provider: "gemini";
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

let clientCache: { key: string; client: OpenAI } | null = null;

function getClient(gemini: GeminiSettings): OpenAI {
  const key = `${gemini.baseUrl}:${gemini.model}:${gemini.apiKey.slice(0, 6)}`;
  if (clientCache?.key === key) return clientCache.client;
  const client = new OpenAI({
    apiKey: gemini.apiKey,
    baseURL: gemini.baseUrl,
    timeout: AI_REQUEST_TIMEOUT_MS,
    maxRetries: 0,
  });
  clientCache = { key, client };
  return client;
}

async function requestCompletion(
  gemini: GeminiSettings,
  params: CallAiParams<unknown>,
  temperature: number,
): Promise<string> {
  const client = getClient(gemini);
  const response = await client.chat.completions.create(
    {
      model: gemini.model,
      messages: [
        { role: "system", content: params.system },
        { role: "user", content: params.user },
      ],
      temperature,
      max_tokens: 1600,
    },
    { timeout: AI_REQUEST_TIMEOUT_MS, maxRetries: 0 },
  );
  return response.choices?.[0]?.message?.content?.trim() ?? "";
}

/**
 * الدالة الموحّدة لاستدعاء Google Gemini.
 * - مهلة 25 ثانية لكل طلب.
 * - عند 429/402/401/500/503/timeout/network: إعادة محاولة واحدة بعد ثانيتين.
 * - عند رد غير صالح لمهام JSON: إعادة محاولة واحدة بدرجة حرارة 0.2.
 * - عند فشل كل المحاولات: رسالة عربية آمنة «المساعد مشغول حاليًا، جرّب بعد قليل».
 */
export async function callAI<T = string>(
  params: CallAiParams<T>,
): Promise<CallAiSuccess<T> | CallAiFailure> {
  const attempts: AttemptRecord[] = [];
  const gemini = getGemini();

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

  const baseTemperature = params.temperature ?? 0.4;
  let temperature = baseTemperature;
  let requestRetryUsed = false;
  let lowTempRetryUsed = false;
  let lastErrorType: AiFailureType = "unknown";
  let quotaFailure = false;

  const maxAttempts = 5; // سقف أمان داخلي (طلب + إعادة + إعادة بدرجة حرارة أقل)

  for (let attemptIndex = 0; attemptIndex < maxAttempts; attemptIndex += 1) {
    try {
      const text = await requestCompletion(gemini, params, temperature);

      if (!text) {
        throw Object.assign(new Error("empty response"), { name: "EmptyResponse" });
      }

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
  baseUrl: string;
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
    baseUrl: gemini.baseUrl,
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
