/**
 * مركزيّة قراءة متغيرات البيئة — كل القيم تُقرأ عبر process.env فقط
 * مع قيم افتراضية آمنة حتى تعمل المعاينة بدون أي مفاتيح.
 *
 * مزوّد الذكاء الاصطناعي الوحيد: Google Gemini عبر **Native API**
 * (generativelanguage.googleapis.com/v1beta/models/{model}:generateContent) باستخدام fetch مباشرة.
 */
export const AI_PROVIDER = "gemini-native" as const;
export type AiProviderId = typeof AI_PROVIDER;

/** قاعدة Gemini Native API (بدون /openai ولا أي توافق OpenAI) */
export const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

export type GeminiSettings = {
  provider: AiProviderId;
  label: string;
  apiKey: string;
  model: string;
  /** مسار الـ endpoint الفعلي (للعرض في لوحة الأدمن) */
  endpoint: string;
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
 * إعدادات Google Gemini Native API.
 * - المتغيرات الفارغة تُتجاهل.
 * - توافق خلفي: GEMINI_API_KEY ← AI_API_KEY ، GEMINI_MODEL ← AI_MODEL (لا يوجد base URL).
 */
export function getGemini(): GeminiSettings {
  const model = firstNonEmpty(process.env.GEMINI_MODEL, process.env.AI_MODEL, "gemini-2.5-flash");
  return {
    provider: AI_PROVIDER,
    label: "Google Gemini (Native API)",
    apiKey: firstNonEmpty(process.env.GEMINI_API_KEY, process.env.AI_API_KEY),
    model,
    endpoint: `${GEMINI_API_BASE}/models/${model}:generateContent`,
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
