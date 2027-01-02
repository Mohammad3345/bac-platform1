import type { ProviderSummary } from "@/lib/providers";
import type { AiFailureType } from "@/lib/types";

export const FAILURE_LABELS: Record<AiFailureType, string> = {
  no_key: "لا يوجد مفتاح",
  cooldown: "تهدئة مؤقتة",
  rate_limit: "تجاوز الحد (429)",
  quota: "نفاد الرصيد (402)",
  unauthorized: "مفتاح غير صالح (401)",
  server_error: "خطأ لدى المزود (5xx)",
  timeout: "انتهت المهلة (timeout)",
  network_error: "خطأ شبكة",
  invalid_response: "رد غير صالح",
  unknown: "خطأ غير معروف",
};

export function failureLabel(type?: AiFailureType | null): string {
  if (!type) return "—";
  return FAILURE_LABELS[type] ?? type;
}

function timeLabel(input?: string | null): string {
  if (!input) return "—";
  try {
    return new Date(input).toLocaleString("ar-EG", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return input;
  }
}

export default function ProviderStatusCards({
  providers,
  order,
  storageNote,
}: {
  providers: ProviderSummary[];
  order: string;
  storageNote?: string;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="chip bg-brand-50 text-brand-700">ترتيب المحاولة: {order}</span>
        <span className="chip bg-slate-100 text-slate-600">التبديل تلقائي عند الفشل أو نفاد الحصة</span>
        <span className="chip bg-slate-100 text-slate-600">مهلة الطلب ٢٥ ثانية</span>
        {storageNote && <span className="chip bg-amber-50 text-amber-700">{storageNote}</span>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {providers.map((provider, index) => {
          const cooling = provider.cooldownSeconds > 0;
          return (
            <div
              key={provider.id}
              className={`rounded-2xl border p-4 ${
                cooling ? "border-amber-200 bg-amber-50/40" : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display text-base font-bold text-slate-900">
                    <span className="me-1 text-xs text-slate-400">#{index + 1}</span>
                    {provider.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500" dir="ltr">
                    {provider.model}
                  </p>
                </div>
                <span
                  className={`chip ${provider.hasKey ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
                >
                  {provider.hasKey ? "المفتاح: نعم ✓" : "المفتاح: لا"}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-[11px]">
                <div className="rounded-lg bg-slate-50 py-1.5">
                  <p className="font-bold text-emerald-700">{provider.successCount}</p>
                  <p className="text-slate-500">نجاح</p>
                </div>
                <div className="rounded-lg bg-slate-50 py-1.5">
                  <p className="font-bold text-rose-700">{provider.failureCount}</p>
                  <p className="text-slate-500">فشل</p>
                </div>
                <div className="rounded-lg bg-slate-50 py-1.5">
                  <p className="font-bold text-amber-700">{provider.quotaCount}</p>
                  <p className="text-slate-500">429/رصيد</p>
                </div>
              </div>

              <div className="mt-2 space-y-1 text-[11px] text-slate-500">
                <p>
                  <span className="font-semibold text-slate-700">حالة التهدئة: </span>
                  {cooling ? (
                    <span className="font-bold text-amber-700">
                      نشطة — متبقٍ {provider.cooldownSeconds} ثانية
                    </span>
                  ) : (
                    <span className="font-bold text-emerald-700">لا توجد تهدئة</span>
                  )}
                </p>
                <p>
                  <span className="font-semibold text-slate-700">آخر خطأ: </span>
                  {failureLabel(provider.lastErrorType)} · {timeLabel(provider.lastErrorAt)}
                </p>
                <p>
                  <span className="font-semibold text-slate-700">آخر نجاح: </span>
                  {timeLabel(provider.lastSuccessAt)}
                  {provider.lastModel ? ` · ${provider.lastModel}` : ""}
                </p>
                <p className="truncate" dir="ltr" title={provider.baseUrl}>
                  {provider.baseUrl}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
