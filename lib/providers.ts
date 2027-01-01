import OpenAI from "openai";
import {
  AI_REQUEST_TIMEOUT_MS,
  BUSY_MESSAGE,
  PROVIDER_COOLDOWN_MS,
  configuredProviders,
  getConfig,
  getProviders,
  type ProviderId,
  type ProviderSettings,
} from "./config";
import { aiProviderStatus, nowIso } from "./db";
import type { AiFailureType, AiProviderStatus } from "./types";

/* ----------------------------- حالة التهدئة ----------------------------- */

const GLOBAL = globalThis as unknown as { __bacCooldown?: Map<string, number> };
const cooldownMemory: Map<string, number> = (GLOBAL.__bacCooldown ??= new Map());

export function isCoolingDown(provider: ProviderId, at: number = Date.now()): boolean {
  // مصدر سريع في الذاكرة + مصدر دائم في قاعدة البيانات (يُقرأ عند كل فحص)
  const memoryUntil = cooldownMemory.get(provider) ?? 0;
  return memoryUntil > at;
}

export function cooldownRemainingSeconds(provider: ProviderId): number {
  const until = cooldownMemory.get(provider) ?? 0;
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

export function startCooldown(provider: ProviderId, ms: number = PROVIDER_COOLDOWN_MS): number {
  const until = Date.now() + ms;
  cooldownMemory.set(provider, until);
  return until;
}

export function clearCooldown(provider: ProviderId): void {
  cooldownMemory.delete(provider);
}

/* --------------------------- تصنيف الأخطاء --------------------------- */

export function classifyError(error: unknown): { type: AiFailureType; status?: number; isQuota: boolean } {
  const err = error as {
    status?: number;
    code?: string;
    name?: string;
    message?: string;
  };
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

/* --------------------------- سجل حالة المزودين --------------------------- */

function emptyStatus(provider: ProviderId): AiProviderStatus {
  return {
    id: `provider_${provider}`,
    provider,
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

export async function getProviderStatuses(): Promise<AiProviderStatus[]> {
  const rows = await aiProviderStatus.all();
  return getProviders().map((provider) => {
    const found = rows.find((row) => row.provider === provider.id);
    if (!found) return emptyStatus(provider.id);
    // مزامنة التهدئة بين الذاكرة وقاعدة البيانات
    if (found.cooldownUntil) {
      const until = new Date(found.cooldownUntil).getTime();
      if (until > Date.now()) {
        const current = cooldownMemory.get(provider.id) ?? 0;
        if (until > current) cooldownMemory.set(provider.id, until);
      } else if ((cooldownMemory.get(provider.id) ?? 0) <= Date.now()) {
        cooldownMemory.delete(provider.id);
      }
    }
    return found;
  });
}

async function recordProviderOutcome(
  provider: ProviderId,
  outcome: {
    success: boolean;
    model: string;
    errorType?: AiFailureType;
    isQuota?: boolean;
    cooldownUntil?: number | null;
  },
): Promise<void> {
  const rows = await aiProviderStatus.all();
  const existing = rows.find((row) => row.provider === provider) ?? emptyStatus(provider);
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
      outcome.cooldownUntil != null ? new Date(outcome.cooldownUntil).toISOString() : existing.cooldownUntil,
    updatedAt: stamp,
  };

  if (existing.id && rows.some((row) => row.id === existing.id)) {
    await aiProviderStatus.update(existing.id, patch);
  } else {
    await aiProviderStatus.insert({ ...emptyStatus(provider), ...patch });
  }
}

/* ------------------------------ الاستدعاء ------------------------------ */

export type AiTaskType = "chat" | "summary" | "exam" | "quick";

export type AttemptRecord = {
  provider: ProviderId | "local";
  model: string;
  success: boolean;
  errorType?: AiFailureType;
  status?: number;
};

export type CallAiParams<T> = {
  system: string;
  user: string;
  temperature?: number;
  taskType: AiTaskType;
  /** مُحلّل اختياري للتحقق من صحة الرد (مثل مهام JSON) — إن فشل ننتقل للمزود التالي */
  parse?: (text: string) => T | null;
};

export type CallAiSuccess<T> = {
  ok: true;
  text: string;
  value: T;
  provider: ProviderId;
  model: string;
  attempts: AttemptRecord[];
};

export type CallAiFailure = {
  ok: false;
  /** رسالة عربية آمنة للطالب بدون أي تفاصيل تقنية */
  text: string;
  attempts: AttemptRecord[];
  hasConfiguredProvider: boolean;
  errorType: AiFailureType;
};

let clientCache: Map<string, OpenAI> = new Map();

function getClient(provider: ProviderSettings): OpenAI {
  const key = `${provider.id}:${provider.baseUrl}:${provider.model}:${provider.apiKey.slice(0, 6)}`;
  const cached = clientCache.get(key);
  if (cached) return cached;
  const client = new OpenAI({
    apiKey: provider.apiKey,
    baseURL: provider.baseUrl,
    timeout: AI_REQUEST_TIMEOUT_MS,
    maxRetries: 0,
    defaultHeaders: provider.extraHeaders,
  });
  clientCache.set(key, client);
  return client;
}

/**
 * الدالة الموحّدة لاستدعاء الذكاء الاصطناعي.
 * ترتيب المحاولة يتبع AI_PROVIDER_ORDER، ومع أي فشل (429/402/401/5xx/timeout/network/مفتاح غائب)
 * ننتقل تلقائيًا إلى المزود التالي. عند فشل الجميع تُعاد رسالة عربية آمنة.
 */
export async function callAI<T = string>(params: CallAiParams<T>): Promise<CallAiSuccess<T> | CallAiFailure> {
  const attempts: AttemptRecord[] = [];
  const providers = getProviders();
  const usable = providers.filter((provider) => provider.apiKey.length > 0);

  if (usable.length === 0) {
    const failure: CallAiFailure = {
      ok: false,
      text: BUSY_MESSAGE,
      attempts,
      hasConfiguredProvider: false,
      errorType: "no_key",
    };
    return failure;
  }

  for (const provider of providers) {
    // لا مفتاح → تجاهل المزود بصمت
    if (provider.apiKey.length === 0) {
      attempts.push({ provider: provider.id, model: provider.model, success: false, errorType: "no_key" });
      continue;
    }

    // تهدئة سارية → تخطّي سريع
    if (isCoolingDown(provider.id)) {
      attempts.push({ provider: provider.id, model: provider.model, success: false, errorType: "cooldown" });
      continue;
    }

    try {
      const client = getClient(provider);
      const response = await client.chat.completions.create(
        {
          model: provider.model,
          messages: [
            { role: "system", content: params.system },
            { role: "user", content: params.user },
          ],
          temperature: params.temperature ?? 0.4,
          max_tokens: 1600,
        },
        { timeout: AI_REQUEST_TIMEOUT_MS, maxRetries: 0 },
      );

      const text = response.choices?.[0]?.message?.content?.trim() ?? "";
      if (!text) throw Object.assign(new Error("empty response"), { name: "EmptyResponse" });

      if (params.parse) {
        const parsed = params.parse(text);
        if (parsed === null) {
          attempts.push({
            provider: provider.id,
            model: provider.model,
            success: false,
            errorType: "invalid_response",
          });
          await recordProviderOutcome(provider.id, {
            success: false,
            model: provider.model,
            errorType: "invalid_response",
          });
          continue;
        }
        attempts.push({ provider: provider.id, model: provider.model, success: true });
        clearCooldown(provider.id);
        await recordProviderOutcome(provider.id, { success: true, model: provider.model });
        return {
          ok: true,
          text,
          value: parsed,
          provider: provider.id,
          model: provider.model,
          attempts,
        };
      }

      attempts.push({ provider: provider.id, model: provider.model, success: true });
      clearCooldown(provider.id);
      await recordProviderOutcome(provider.id, { success: true, model: provider.model });
      return {
        ok: true,
        text,
        value: text as unknown as T,
        provider: provider.id,
        model: provider.model,
        attempts,
      };
    } catch (error) {
      const { type, status, isQuota } = classifyError(error);
      const cooldownUntil = isQuota ? startCooldown(provider.id) : null;

      attempts.push({ provider: provider.id, model: provider.model, success: false, errorType: type, status });
      await recordProviderOutcome(provider.id, {
        success: false,
        model: provider.model,
        errorType: type,
        isQuota,
        cooldownUntil,
      });
      continue;
    }
  }

  const failure: CallAiFailure = {
    ok: false,
    text: BUSY_MESSAGE,
    attempts,
    hasConfiguredProvider: true,
    errorType: attempts.at(-1)?.errorType ?? "unknown",
  };
  return failure;
}

/** ملخص جاهز للوحة الأدمن: المفتاح موجود؟ النجاحات/الفشل/التهدئة */
export type ProviderSummary = {
  id: ProviderId;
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

export async function providerSummaries(): Promise<ProviderSummary[]> {
  const statuses = await getProviderStatuses();
  return getProviders().map((provider) => {
    const status = statuses.find((row) => row.provider === provider.id) ?? emptyStatus(provider.id);
    const dbCooldown = status.cooldownUntil ? new Date(status.cooldownUntil).getTime() : 0;
    const memoryCooldown = cooldownMemory.get(provider.id) ?? 0;
    const until = Math.max(dbCooldown, memoryCooldown);
    return {
      id: provider.id,
      label: provider.label,
      model: provider.model,
      baseUrl: provider.baseUrl,
      hasKey: provider.apiKey.length > 0,
      successCount: status.successCount,
      failureCount: status.failureCount,
      quotaCount: status.quotaCount,
      lastErrorType: status.lastErrorType,
      lastErrorAt: status.lastErrorAt,
      lastSuccessAt: status.lastSuccessAt,
      lastModel: status.lastModel,
      cooldownSeconds: Math.max(0, Math.ceil((until - Date.now()) / 1000)),
    };
  });
}

export function providerOrderLabel(): string {
  return getConfig().providerOrder.join(" → ");
}

export function hasAnyProviderKey(): boolean {
  return configuredProviders().length > 0;
}
