import ProviderStatusCards, { failureLabel } from "@/components/admin/ProviderStatus";
import StatCard from "@/components/StatCard";
import { getConfig } from "@/lib/config";
import { aiCache, aiLogs, platformStats } from "@/lib/db";
import { providerSummaries } from "@/lib/providers";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "مزودو الذكاء الاصطناعي | لوحة الأدمن" };
export const dynamic = "force-dynamic";

const KIND_LABEL: Record<string, string> = {
  chat: "اسأل المعلم",
  summary: "تلخيص",
  exam: "امتحان AI",
};

const MODE_LABEL: Record<string, string> = {
  ai: "مزود حقيقي",
  local: "احتياطي محلي",
  unavailable: "غير متاح",
};

export default async function AdminProvidersPage() {
  const [providers, logs, cacheRows, stats] = await Promise.all([
    providerSummaries(),
    aiLogs.all(),
    aiCache.all(),
    platformStats(),
  ]);
  const orderLabel = getConfig().providerOrder.join(" → ");

  const recent = [...logs].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 30);
  const byProvider = new Map<string, number>();
  for (const log of logs) {
    const key = log.provider ?? "local";
    byProvider.set(key, (byProvider.get(key) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">
          حالة مزودي الذكاء الاصطناعي
        </h1>
        <p className="mt-1 max-w-3xl text-sm leading-7 text-slate-500">
          المنصة تحاول <strong>Gemini</strong> أولًا، ثم تنتقل تلقائيًا إلى <strong>OpenRouter</strong> عند
          الفشل أو نفاد الحصة أو انتهاء المهلة. المزود الذي يعيد 429/402 يُوضع في تهدئة ٦٠ ثانية قبل
          إعادة المحاولة. كل ما يظهر هنا على السيرفر فقط، ولا يُعرض أي مفتاح في الواجهة.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="إجمالي استدعاءات AI" value={stats.aiCalls} icon="🤖" hint="كل طلب واحد = سجل واحد" />
        <StatCard
          label="نسبة إصابة الكاش"
          value={`${stats.cacheHitRate}%`}
          icon="⚡"
          tone="gold"
          hint={`${stats.cacheHits} استجابة من الكاش`}
        />
        <StatCard label="مدخلات الكاش" value={cacheRows.length} icon="🗄️" tone="slate" hint="صلاحية ٣٠ يومًا" />
        <StatCard
          label="طلبات مزودين"
          value={(byProvider.get("gemini") ?? 0) + (byProvider.get("openrouter") ?? 0)}
          icon="🛰️"
          tone="emerald"
          hint={`Gemini: ${byProvider.get("gemini") ?? 0} · OpenRouter: ${byProvider.get("openrouter") ?? 0}`}
        />
      </section>

      <section className="card card-pad">
        <h2 className="section-title">المزودون</h2>
        <p className="mt-1 text-xs text-slate-500">
          عدد النجاحات والفشل والتهدئة الحالية لكل مزود (المفتاح لا يُطبع أبدًا — يظهر وجوده فقط).
        </p>
        <div className="mt-3">
          <ProviderStatusCards providers={providers} order={orderLabel} />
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
            <table className="w-full min-w-[640px] text-start text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-start font-semibold">الوقت</th>
                  <th className="px-3 py-2 text-start font-semibold">المهمة</th>
                  <th className="px-3 py-2 text-start font-semibold">المزود</th>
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
                        {log.provider === "openrouter"
                          ? "🛰️ OpenRouter"
                          : log.provider === "gemini"
                            ? "🤖 Gemini"
                            : "🧑‍🏫 محلي"}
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
          حالة الطلب: {MODE_LABEL.ai} / {MODE_LABEL.local} / {MODE_LABEL.unavailable} — عند فشل جميع
          المزودين تظهر للطالب رسالة «المساعد مشغول حاليًا، جرّب بعد قليل» بدون أي تفاصيل تقنية، ويُستخدم
          المعلم المحلي في التلخيص/بنك الأسئلة للامتحان حتى لا تتعطل الصفحة.
        </p>
      </section>
    </div>
  );
}
