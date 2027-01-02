/**
 * مركزيّة قراءة متغيرات البيئة — كل القيم تُقرأ عبر process.env فقط
 * مع قيم افتراضية آمنة حتى تعمل المعاينة بدون أي مفاتيح.
 *
 * مزوّد الذكاء الاصطناعي الوحيد: Google Gemini (عبر OpenAI SDK).
 */
export const AI_PROVIDER = "gemini" as const;
export type AiProviderId = typeof AI_PROVIDER;

export type GeminiSettings = {
  provider: AiProviderId;
  label: string;
  apiKey: string;
  model: string;
  /** بدون شرطة مائلة في النهاية (الـ SDK يضيف /chat/completions) */
  baseUrl: string;
};

export type AppConfig = {
  adminEmail: string;
  authSecret: string;
  jwtSecret: string;
  databaseUrl: string;
  isProd: boolean;
};

const DEV_FALLBACK_SECRET = "bac-platform-development-only-secret-do-not-use-in-prod";

/** أول قيمة غير فارغة (المتغيرات الفارغة تُتجاهل تلقائيًا) */
export function firstNonEmpty(...values: (string | undefined)[]): string {
  for (const value of values) {
    const trimmed = (value ?? "").trim();
    if (trimmed.length > 0) return trimmed;
  }
  return "";
}

export function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export function ensureTrailingSlash(url: string): string {
  return url.endsWith("/") ? url : `${url}/`;
}

export function getConfig(): AppConfig {
  const authSecret = (process.env.AUTH_SECRET || "").trim();
  const jwtSecret = (process.env.JWT_SECRET || "").trim();

  return {
    // يُقرأ من متغير البيئة فقط — لا يوجد أي بريد مكتوب داخل الكود
    adminEmail: (process.env.ADMIN_EMAIL || "").trim().toLowerCase(),
    authSecret: authSecret || DEV_FALLBACK_SECRET,
    jwtSecret: jwtSecret || authSecret || DEV_FALLBACK_SECRET,
    databaseUrl: (process.env.DATABASE_URL || "").trim(),
    isProd: process.env.NODE_ENV === "production",
  };
}

/**
 * إعدادات Google Gemini.
 * - المتغيرات الفارغة تُتجاهل.
 * - توافق خلفي: GEMINI_API_KEY ← AI_API_KEY ، GEMINI_MODEL ← AI_MODEL ، GEMINI_BASE_URL ← AI_BASE_URL.
 */
export function getGemini(): GeminiSettings {
  return {
    provider: AI_PROVIDER,
    label: "Google Gemini",
    apiKey: firstNonEmpty(process.env.GEMINI_API_KEY, process.env.AI_API_KEY),
    model: firstNonEmpty(process.env.GEMINI_MODEL, process.env.AI_MODEL, "gemini-1.5-flash"),
    baseUrl: stripTrailingSlash(
      firstNonEmpty(
        process.env.GEMINI_BASE_URL,
        process.env.AI_BASE_URL,
        "https://generativelanguage.googleapis.com/v1beta/openai/",
      ),
    ),
  };
}

/** هل يوجد مفتاح Gemini؟ (وإلا يعمل المعلم المحلي الاحتياطي) */
export function hasAiKey(): boolean {
  return getGemini().apiKey.length > 0;
}

export const AI_CACHE_TTL_DAYS = 30;
export const AI_CACHE_TTL_MS = AI_CACHE_TTL_DAYS * 24 * 60 * 60 * 1000;
export const AI_REQUEST_TIMEOUT_MS = 25_000;
/** انتظار قبل إعادة المحاولة الواحدة عند خطأ في الطلب */
export const AI_RETRY_DELAY_MS = 2_000;
/** درجة حرارة أقل لإعادة المحاولة عند رد غير صالح */
export const AI_LOW_TEMPERATURE = 0.2;
/** تهدئة قصيرة بعد نفاد الحصة/تجاوز الحد لتجنّب إغراق المزود */
export const PROVIDER_COOLDOWN_MS = 60_000;
export const BUSY_MESSAGE = "المساعد مشغول حاليًا، جرّب بعد قليل";
