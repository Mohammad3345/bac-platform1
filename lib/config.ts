/**
 * مركزيّة قراءة متغيرات البيئة — كل القيم تُقرأ عبر process.env فقط
 * مع قيم افتراضية آمنة حتى تعمل المعاينة بدون أي مفاتيح.
 */
export type AppConfig = {
  adminEmail: string;
  authSecret: string;
  jwtSecret: string;
  aiApiKey: string;
  aiModel: string;
  aiBaseUrl: string;
  databaseUrl: string;
  isProd: boolean;
};

const DEV_FALLBACK_SECRET = "bac-platform-development-only-secret-do-not-use-in-prod";

export function getConfig(): AppConfig {
  const authSecret = (process.env.AUTH_SECRET || "").trim();
  const jwtSecret = (process.env.JWT_SECRET || "").trim();

  return {
    adminEmail: (process.env.ADMIN_EMAIL || "moalrefaey9@gmail.com").trim().toLowerCase(),
    authSecret: authSecret || DEV_FALLBACK_SECRET,
    jwtSecret: jwtSecret || authSecret || DEV_FALLBACK_SECRET,
    aiApiKey: (process.env.AI_API_KEY || "").trim(),
    aiModel: (process.env.AI_MODEL || "gemini-1.5-flash").trim(),
    aiBaseUrl: ensureTrailingSlash(
      (process.env.AI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai/").trim(),
    ),
    databaseUrl: (process.env.DATABASE_URL || "").trim(),
    isProd: process.env.NODE_ENV === "production",
  };
}

export function ensureTrailingSlash(url: string): string {
  return url.endsWith("/") ? url : `${url}/`;
}

/** هل يوجد مفتاح AI حقيقي؟ إن لا، يعمل المعلم المحلي الاحتياطي. */
export function hasAiKey(): boolean {
  return getConfig().aiApiKey.length > 0;
}

export const AI_CACHE_TTL_DAYS = 30;
export const AI_CACHE_TTL_MS = AI_CACHE_TTL_DAYS * 24 * 60 * 60 * 1000;
