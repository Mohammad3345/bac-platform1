import Link from "next/link";
import StatCard from "@/components/StatCard";
import ProviderStatusCards from "@/components/admin/ProviderStatus";
import { getConfig } from "@/lib/config";
import { platformStats, users, aiCache, aiLogs, attempts } from "@/lib/db";
import { providerSummaries } from "@/lib/providers";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "لوحة الأدمن | منصة البكالوريا" };
export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const [stats, allUsers, cacheRows, logs, allAttempts, providers] = await Promise.all([
    platformStats(),
    users.all(),
    aiCache.all(),
    aiLogs.all(),
    attempts.all(),
    providerSummaries(),
  ]);
  const orderLabel = getConfig().providerOrder.join(" → ");

  const recentUsers = [...allUsers]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 5);

  const recentLogs = [...logs].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 6);

  const cacheHitSum = cacheRows.reduce((sum, row) => sum + row.hitCount, 0);
  const activeCache = cacheRows.filter((row) => new Date(row.expiresAt).getTime() > Date.now()).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            نظرة عامة على المنصة
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            متابعة النمو، المحتوى، واستخدام الذكاء الاصطناعي والكاش.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/books" className="btn-primary !py-2 text-xs">
            📎 رفع كتاب
          </Link>
          <Link href="/admin/questions" className="btn-ghost !py-2 text-xs">
            ❓ إضافة سؤال
          </Link>
        </div>
      </header>

      {/* العداد الرئيسي */}
      <section className="overflow-hidden rounded-3xl bg-gradient-to-l from-brand-700 via-brand-600 to-brand-500 p-6 text-white shadow-glow sm:p-8">
        <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-brand-100">إجمالي عدد المستخدمين</p>
            <p className="mt-1 font-display text-5xl font-black leading-none sm:text-6xl">
              {stats.users}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-white/15 px-3 py-1 font-bold">
                🆕 جديد اليوم: {stats.newUsersToday}
              </span>
              <span className="rounded-full bg-white/15 px-3 py-1 font-bold">
                📅 هذا الأسبوع: {stats.newUsersWeek}
              </span>
              <span className="rounded-full bg-white/15 px-3 py-1 font-bold">
                🧪 محاولات الاختبارات: {stats.attempts}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-2">
            {[
              { label: "مواد", value: stats.subjects },
              { label: "دروس", value: stats.lessons },
              { label: "أسئلة", value: stats.questions },
              { label: "كتب", value: stats.books },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl bg-white/10 px-4 py-3">
                <p className="font-display text-2xl font-extrabold">{item.value}</p>
                <p className="text-[11px] text-brand-100">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* إحصائيات */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="إجمالي استدعاءات AI" value={stats.aiCalls} icon="🤖" hint="شاملة الكاش والاحتياطي" />
        <StatCard
          label="نسبة إصابة الكاش"
          value={`${stats.cacheHitRate}%`}
          icon="⚡"
          tone="gold"
          hint={`${stats.cacheHits} استجابة من الكاش`}
        />
        <StatCard label="مدخلات الكاش" value={stats.cacheEntries} icon="🗄️" tone="slate" hint={`${activeCache} سارية الصلاحية`} />
        <StatCard
          label="ضغطات الكاش"
          value={cacheHitSum}
          icon="🎯"
          tone="emerald"
          hint="إجمالي مرات إعادة الاستخدام"
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card card-pad">
          <div className="flex items-center justify-between">
            <h2 className="section-title">حالة كاش الذكاء الاصطناعي</h2>
            <span className="chip bg-slate-100 text-slate-600">صلاحية ٣٠ يومًا</span>
          </div>
          <div className="mt-4 space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>نسبة الإصابة</span>
                <span>{stats.cacheHitRate}%</span>
              </div>
              <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-brand-500 to-emerald-400"
                  style={{ width: `${Math.min(100, stats.cacheHitRate)}%` }}
                />
              </div>
            </div>
            <ul className="grid grid-cols-2 gap-2 text-xs">
              <li className="rounded-xl bg-slate-50 p-3">
                <p className="font-bold text-slate-800">{stats.aiCalls}</p>
                <p className="text-slate-500">إجمالي الاستدعاءات</p>
              </li>
              <li className="rounded-xl bg-slate-50 p-3">
                <p className="font-bold text-slate-800">{stats.cacheHits}</p>
                <p className="text-slate-500">من الكاش</p>
              </li>
              <li className="rounded-xl bg-slate-50 p-3">
                <p className="font-bold text-slate-800">{stats.aiCalls - stats.cacheHits}</p>
                <p className="text-slate-500">استدعاء فعلي للمزوّد</p>
              </li>
              <li className="rounded-xl bg-slate-50 p-3">
                <p className="font-bold text-slate-800">{stats.storage === "postgres" ? "Postgres" : "داخلي"}</p>
                <p className="text-slate-500">مخزن البيانات</p>
              </li>
            </ul>
            <p className="rounded-xl bg-brand-50/70 px-3 py-2 text-[11px] leading-6 text-brand-900">
              يتم حذف كاش المادة تلقائيًا عند تعديل محتوى أي درس أو إضافة كتاب جديد للمادة، لتجنّب
              إجابات مبنية على محتوى قديم.
            </p>
          </div>
        </div>

        <div className="card card-pad">
          <div className="flex items-center justify-between">
            <h2 className="section-title">آخر استدعاءات AI</h2>
            <span className="chip bg-slate-100 text-slate-600">{logs.length} سجلًا</span>
          </div>
          {recentLogs.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">لا توجد استدعاءات بعد.</p>
          ) : (
            <ul className="mt-3 space-y-1.5 text-xs">
              {recentLogs.map((log) => (
                <li
                  key={log.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2"
                >
                  <span className="font-semibold text-slate-700">
                    {log.kind === "chat" ? "دردشة" : log.kind === "summary" ? "تلخيص" : "امتحان"}
                  </span>
                  <span
                    className={`chip ${log.cached ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
                  >
                    {log.cached ? "من الكاش" : log.model === "local-fallback" ? "محلي" : "مزوّد AI"}
                  </span>
                  <span className="text-slate-400">{formatDateTime(log.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">حالة مزودي الذكاء الاصطناعي</h2>
          <Link href="/admin/ai" className="text-xs font-bold text-brand-700 hover:underline">
            التفاصيل والسجل الكامل ←
          </Link>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          يُستخدم Gemini أولًا ثم OpenRouter كاحتياطي تلقائي. المفاتيح لا تُعرض أبدًا — يُبيَّن فقط وجودها.
        </p>
        <div className="mt-3">
          <ProviderStatusCards
            providers={providers}
            order={orderLabel}
            storageNote={`إجمالي استدعاءات AI ${stats.aiCalls} · إصابة الكاش ${stats.cacheHitRate}%`}
          />
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card card-pad">
          <div className="flex items-center justify-between">
            <h2 className="section-title">أحدث المستخدمين</h2>
            <Link href="/admin/users" className="text-xs font-bold text-brand-700 hover:underline">
              كل المستخدمين ←
            </Link>
          </div>
          <ul className="mt-3 space-y-2">
            {recentUsers.map((user) => {
              const userAttempts = allAttempts.filter((attempt) => attempt.userId === user.id);
              return (
                <li
                  key={user.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                      {user.name.trim().charAt(0)}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-800">{user.name}</p>
                      <p className="text-[11px] text-slate-500" dir="ltr">
                        {user.email}
                      </p>
                    </div>
                  </div>
                  <div className="text-end text-[11px] text-slate-500">
                    <p>{user.role === "admin" ? "أدمن" : "طالب"}</p>
                    <p>{userAttempts.length} محاولة</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="card card-pad">
          <h2 className="section-title">اختصارات الإدارة</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {[
              { href: "/admin/subjects", label: "إدارة المواد والمسارات", emoji: "📚" },
              { href: "/admin/lessons", label: "إضافة وتعديل الدروس", emoji: "🧩" },
              { href: "/admin/questions", label: "بنك الأسئلة والشرح", emoji: "❓" },
              { href: "/admin/books", label: "رفع الكتب واستخراج النص", emoji: "📎" },
              { href: "/admin/users", label: "متابعة الطلاب", emoji: "👥" },
              { href: "/", label: "عرض الصفحة الرئيسية", emoji: "🏠" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-brand-200 hover:bg-brand-50/50 hover:text-brand-700"
              >
                <span>{item.emoji}</span>
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
