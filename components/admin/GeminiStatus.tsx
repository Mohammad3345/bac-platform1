import type { GeminiSummary } from "@/lib/providers";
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

export default function GeminiStatusCard({
  summary,
  note,
}: {
  summary: GeminiSummary;
  note?: string;
}) {
  const cooling = summary.cooldownSeconds > 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="chip bg-brand-50 text-brand-700">المزوّد: Google Gemini · Native API (وحيد)</span>
        <span className="chip bg-slate-100 text-slate-600">endpoint: models/:generateContent</span>
        <span className="chip bg-slate-100 text-slate-600">مهلة الطلب ٢٥ ثانية</span>
        <span className="chip bg-slate-100 text-slate-600">إعادة محاولة واحدة عند الفشل</span>
        {note && <span className="chip bg-amber-50 text-amber-700">{note}</span>}
      </div>

      <div
        className={`rounded-2xl border p-4 ${
          cooling ? "border-amber-200 bg-amber-50/40" : "border-slate-200 bg-white"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-display text-base font-bold text-slate-900">🤖 {summary.label}</p>
            <p className="mt-0.5 text-[11px] text-slate-500" dir="ltr">
              {summary.model}
            </p>
          </div>
          <span
            className={`chip ${summary.hasKey ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
          >
            {summary.hasKey ? "GEMINI_API_KEY: مضاف ✓" : "GEMINI_API_KEY: غير مضاف"}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-[11px]">
          <div className="rounded-lg bg-slate-50 py-1.5">
            <p className="font-bold text-emerald-700">{summary.successCount}</p>
            <p className="text-slate-500">طلبات ناجحة</p>
          </div>
          <div className="rounded-lg bg-slate-50 py-1.5">
            <p className="font-bold text-rose-700">{summary.failureCount}</p>
            <p className="text-slate-500">مرات الفشل</p>
          </div>
          <div className="rounded-lg bg-slate-50 py-1.5">
            <p className="font-bold text-amber-700">{summary.quotaCount}</p>
            <p className="text-slate-500">429 / نفاد الحصة</p>
          </div>
        </div>

        <div className="mt-2 space-y-1 text-[11px] text-slate-500">
          <p>
            <span className="font-semibold text-slate-700">حالة التهدئة: </span>
            {cooling ? (
              <span className="font-bold text-amber-700">
                نشطة — متبقٍ {summary.cooldownSeconds} ثانية
              </span>
            ) : (
              <span className="font-bold text-emerald-700">لا توجد تهدئة</span>
            )}
          </p>
          <p>
            <span className="font-semibold text-slate-700">آخر خطأ: </span>
            {failureLabel(summary.lastErrorType)} · {timeLabel(summary.lastErrorAt)}
          </p>
          <p>
            <span className="font-semibold text-slate-700">آخر نجاح: </span>
            {timeLabel(summary.lastSuccessAt)}
            {summary.lastModel ? ` · ${summary.lastModel}` : ""}
          </p>
          <p className="truncate" dir="ltr" title={summary.endpoint}>
            {summary.endpoint}
          </p>
        </div>
      </div>
    </div>
  );
}
