/**
 * مركزيّة قراءة متغيرات البيئة — كل القيم تُقرأ عبر process.env فقط
 * مع قيم افتراضية آمنة حتى تعمل المعاينة بدون أي مفاتيح.
 *
 * مزودا الذكاء الاصطناعي:
 *  1) Gemini (أساسي)
 *  2) OpenRouter (احتياطي تلقائي عند فشل الأول أو نفاد الحصة)
 * الترتيب يُقرأ من AI_PROVIDER_ORDER (الافتراضي: gemini,openrouter).
 */
export type ProviderId = "gemini" | "openrouter";

export type ProviderSettings = {
  id: ProviderId;
  label: string;
  apiKey: string;
  model: string;
  /** بدون شرطة مائلة في النهاية (الـ SDK يضيف /chat/completions) */
  baseUrl: string;
  extraHeaders: Record<string, string>;
};

export type AppConfig = {
  adminEmail: string;
  authSecret: string;
  jwtSecret: string;
  databaseUrl: string;
  isProd: boolean;
  appUrl: string;
  providerOrder: ProviderId[];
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

export function parseProviderOrder(raw: string | undefined): ProviderId[] {
  const source = firstNonEmpty(raw, "gemini,openrouter");
  const seen = new Set<ProviderId>();
  const order: ProviderId[] = [];
  for (const chunk of source.split(",")) {
    const id = chunk.trim().toLowerCase();
    if (id !== "gemini" && id !== "openrouter") continue;
    if (seen.has(id)) continue;
    seen.add(id);
    order.push(id);
  }
  return order.length > 0 ? order : ["gemini", "openrouter"];
}

export function getConfig(): AppConfig {
  const authSecret = (process.env.AUTH_SECRET || "").trim();
  const jwtSecret = (process.env.JWT_SECRET || "").trim();

  return {
    adminEmail: (process.env.ADMIN_EMAIL || "moalrefaey9@gmail.com").trim().toLowerCase(),
    authSecret: authSecret || DEV_FALLBACK_SECRET,
    jwtSecret: jwtSecret || authSecret || DEV_FALLBACK_SECRET,
    databaseUrl: (process.env.DATABASE_URL || "").trim(),
    isProd: process.env.NODE_ENV === "production",
    appUrl: firstNonEmpty(process.env.NEXT_PUBLIC_APP_URL, "https://bac-platform.app"),
    providerOrder: parseProviderOrder(process.env.AI_PROVIDER_ORDER),
  };
}

/**
 * إعدادات كل مزود متاح بالترتيب المطلوب.
 * - المتغيرات الفارغة تُتجاهل.
 * - توافق خلفي: GEMINI_API_KEY ← AI_API_KEY ، GEMINI_MODEL ← AI_MODEL ، GEMINI_BASE_URL ← AI_BASE_URL.
 */
export function getProviders(): ProviderSettings[] {
  const order = getConfig().providerOrder;
  const appTitle = "Bac Platform";
  const referer = getConfig().appUrl;

  const definitions: Record<ProviderId, ProviderSettings> = {
    gemini: {
      id: "gemini",
      label: "Google Gemini",
      apiKey: firstNonEmpty(process.env.GEMINI_API_KEY, process.env.AI_API_KEY),
      model: firstNonEmpty(
        process.env.GEMINI_MODEL,
        process.env.AI_MODEL,
        "gemini-1.5-flash",
      ),
      baseUrl: stripTrailingSlash(
        firstNonEmpty(
          process.env.GEMINI_BASE_URL,
          process.env.AI_BASE_URL,
          "https://generativelanguage.googleapis.com/v1beta/openai/",
        ),
      ),
      extraHeaders: {},
    },
    openrouter: {
      id: "openrouter",
      label: "OpenRouter",
      apiKey: firstNonEmpty(process.env.OPENROUTER_API_KEY),
      model: firstNonEmpty(process.env.OPENROUTER_MODEL, "google/gemini-2.0-flash-001"),
      baseUrl: stripTrailingSlash(
        firstNonEmpty(process.env.OPENROUTER_BASE_URL, "https://openrouter.ai/api/v1"),
      ),
      // ترويسات إلزامية لتجنّب رفض/تقييد الطلبات من OpenRouter
      extraHeaders: {
        "HTTP-Referer": referer,
        "X-Title": appTitle,
      },
    },
  };

  const ordered = order.map((id) => definitions[id]);
  // مزود خارج AI_PROVIDER_ORDER لكن لديه مفتاح → يُستخدم كملاذ أخير بدل تعطيل الذكاء الاصطناعي
  const extra = (["gemini", "openrouter"] as ProviderId[])
    .filter((id) => !order.includes(id))
    .map((id) => definitions[id])
    .filter((provider) => provider.apiKey.length > 0);
  return [...ordered, ...extra];
}

export function getProvider(id: ProviderId): ProviderSettings {
  const found = getProviders().find((provider) => provider.id === id);
  if (found) return found;
  return {
    id,
    label: id === "gemini" ? "Google Gemini" : "OpenRouter",
    apiKey: "",
    model: id === "gemini" ? "gemini-1.5-flash" : "google/gemini-2.0-flash-001",
    baseUrl:
      id === "gemini"
        ? "https://generativelanguage.googleapis.com/v1beta/openai"
        : "https://openrouter.ai/api/v1",
    extraHeaders: {},
  };
}

/** هل يوجد مزود واحد على الأقل لديه مفتاح؟ */
export function hasAiKey(): boolean {
  return getProviders().some((provider) => provider.apiKey.length > 0);
}

/** قائمة المزودين الذين لديهم مفاتيح فعلية بالترتيب */
export function configuredProviders(): ProviderSettings[] {
  return getProviders().filter((provider) => provider.apiKey.length > 0);
}

export const AI_CACHE_TTL_DAYS = 30;
export const AI_CACHE_TTL_MS = AI_CACHE_TTL_DAYS * 24 * 60 * 60 * 1000;
export const AI_REQUEST_TIMEOUT_MS = 25_000;
export const PROVIDER_COOLDOWN_MS = 60_000;
export const BUSY_MESSAGE = "المساعد مشغول حاليًا، جرّب بعد قليل";
