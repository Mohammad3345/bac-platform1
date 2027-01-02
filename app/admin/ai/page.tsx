import GeminiStatusCard, { failureLabel } from "@/components/admin/GeminiStatus";
import StatCard from "@/components/StatCard";
import { aiCache, aiLogs, platformStats } from "@/lib/db";
import { geminiSummary } from "@/lib/providers";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "حالة مزود الذكاء الاصطناعي | لوحة الأدمن" };
export const dynamic = "force-dynamic";

const KIND_LABEL: Record<string, string> = {
  chat: "اسأل المعلم",
  summary: "تلخيص",
  exam: "امتحان AI",
};

export default async function AdminProvidersPage() {
  const [gemini, logs, cacheRows, stats] = await Promise.all([
    geminiSummary(),
    aiLogs.all(),
    aiCache.all(),
    platformStats(),
  ]);

  const recent = [...logs].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 30);
  const geminiRequests = logs.filter((log) => log.provider === "gemini").length;
  const failures = logs.filter((log) => log.success === false).length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">
          حالة مزود الذكاء الاصطناعي
        </h1>
        <p className="mt-1 max-w-3xl text-sm leading-7 text-slate-500">
          المنصة تستخدم <strong>Google Gemini</strong> كمزوّد وحيد لخدمات اسأل المعلم والتلخيص وامتحان AI.
          مهلة الطلب ٢٥ ثانية، وعند خطأ (429 / 402 / 401 / 5xx / مهلة / شبكة) تُجرَّب المحاولة مرة واحدة
          بعد ثانيتين، وإن فشلت تظهر للطالب رسالة مهذّبة بدون أي تفاصيل تقنية. كل ما يظهر هنا على السيرفر
          فقط، ولا تُعرض قيمة المفتاح إطلاقًا.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="إجمالي استدعاءات AI" value={stats.aiCalls} icon="🤖" hint="كل طلب = سجل واحد" />
        <StatCard
          label="نسبة إصابة الكاش"
          value={`${stats.cacheHitRate}%`}
          icon="⚡"
          tone="gold"
          hint={`${stats.cacheHits} استجابة من الكاش`}
        />
        <StatCard label="مدخلات الكاش" value={cacheRows.length} icon="🗄️" tone="slate" hint="صلاحية ٣٠ يومًا" />
        <StatCard
          label="مرات الفشل"
          value={failures}
          icon="⚠️"
          tone="rose"
          hint={`${geminiRequests} طلبًا عبر Gemini`}
        />
      </section>

      <section className="card card-pad">
        <h2 className="section-title">المزوّد</h2>
        <p className="mt-1 text-xs text-slate-500">
          وجود المفتاح (نعم/لا) بدون إظهاره، مع عدّادات النجاح/الفشل/429 وحالة التهدئة الحالية.
        </p>
        <div className="mt-3">
          <GeminiStatusCard summary={gemini} />
        </div>
      </section>

      <section className="card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">آخر الطلبات</h2>
          <span className="chip bg-slate-100 text-slate-600">{logs.length} سجلًا</span>
        </div>

        {recent.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">لا توجد طلبات مسجّلة بعد.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[600px] text-start text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-start font-semibold">الوقت</th>
                  <th className="px-3 py-2 text-start font-semibold">المهمة</th>
                  <th className="px-3 py-2 text-start font-semibold">المصدر</th>
                  <th className="px-3 py-2 text-start font-semibold">من الكاش</th>
                  <th className="px-3 py-2 text-start font-semibold">الحالة</th>
                  <th className="px-3 py-2 text-start font-semibold">الموديل</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((log) => {
                  const success = log.success !== false;
                  return (
                    <tr key={log.id} className="border-t border-slate-100">
                      <td className="px-3 py-2 text-[11px] text-slate-500">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="px-3 py-2 text-xs font-semibold text-slate-700">
                        {KIND_LABEL[log.kind] ?? log.kind}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-600">
                        {log.provider === "gemini" ? "🤖 Gemini" : "🧑‍🏫 معلم محلي"}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {log.cached ? (
                          <span className="chip bg-emerald-50 text-emerald-700">نعم</span>
                        ) : (
                          <span className="chip bg-slate-100 text-slate-500">لا</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {success ? (
                          <span className="chip bg-emerald-50 text-emerald-700">نجاح</span>
                        ) : (
                          <span className="chip bg-rose-50 text-rose-700">
                            فشل — {failureLabel(log.errorType)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-slate-500" dir="ltr">
                        {log.model || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-3 rounded-xl bg-brand-50/70 px-3 py-2 text-[11px] leading-6 text-brand-900">
          عند فشل Gemini بعد إعادة المحاولة تظهر للطالب رسالة «المساعد مشغول حاليًا، جرّب بعد قليل» بدون
          أي تفاصيل تقنية، ويُستخدم المعلم المحلي في التلخيص وبنك الأسئلة في الامتحان حتى لا تتعطل الصفحة.
          ولا يُخزَّن الفشل في الكاش.
        </p>
      </section>
    </div>
  );
}
