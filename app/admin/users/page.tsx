import Link from "next/link";
import StatCard from "@/components/StatCard";
import { requireAdmin } from "@/lib/auth";
import { attempts, mistakes, platformStats, users } from "@/lib/db";
import { TRACK_LABELS } from "@/lib/tracks";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  // حماية من قاعدة البيانات قبل أي قراءة بيانات
  await requireAdmin();
  const [allUsers, allAttempts, allMistakes, stats] = await Promise.all([
    users.all(),
    attempts.all(),
    mistakes.all(),
    platformStats(),
  ]);

  const rows = allUsers
    .map((user) => {
      const userAttempts = allAttempts.filter((attempt) => attempt.userId === user.id);
      const answered = userAttempts.reduce((sum, attempt) => sum + attempt.total, 0);
      const correct = userAttempts.reduce((sum, attempt) => sum + attempt.score, 0);
      const userMistakes = allMistakes.filter((mistake) => mistake.userId === user.id);
      return {
        user,
        attemptCount: userAttempts.length,
        average: answered === 0 ? 0 : Math.round((correct / answered) * 100),
        mistakeCount: userMistakes.filter((mistake) => !mistake.mastered).length,
        lastAttempt: userAttempts
          .map((attempt) => attempt.createdAt)
          .sort()
          .reverse()[0],
      };
    })
    .sort((a, b) => (a.user.createdAt < b.user.createdAt ? 1 : -1));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">المستخدمون</h1>
        <p className="mt-1 text-sm text-slate-500">
          {stats.users} حسابًا — إدارة الأدوار (ترقية/إلغاء) من{" "}
          <Link href="/admin/roles" className="font-bold text-amber-700 hover:underline">
            إدارة الأدمن
          </Link>
          . الدور محفوظ في قاعدة البيانات، و<code className="rounded bg-slate-100 px-1">ADMIN_EMAIL</code>{" "}
          مسار استرجاع أولي فقط.
        </p>
      </header>

      <section className="grid grid-cols-3 gap-3">
        <StatCard label="إجمالي المستخدمين" value={stats.users} icon="👥" />
        <StatCard label="جدد اليوم" value={stats.newUsersToday} icon="🆕" tone="emerald" />
        <StatCard label="هذا الأسبوع" value={stats.newUsersWeek} icon="📅" tone="gold" />
      </section>

      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-start text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">المستخدم</th>
                <th className="px-4 py-3 text-start font-semibold">الدور</th>
                <th className="px-4 py-3 text-start font-semibold">المسار</th>
                <th className="px-4 py-3 text-start font-semibold">المحاولات</th>
                <th className="px-4 py-3 text-start font-semibold">متوسط الدرجات</th>
                <th className="px-4 py-3 text-start font-semibold">أخطاء قائمة</th>
                <th className="px-4 py-3 text-start font-semibold">تاريخ التسجيل</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ user, attemptCount, average, mistakeCount, lastAttempt }) => (
                <tr key={user.id} className="border-t border-slate-100">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                        {user.name.trim().charAt(0)}
                      </span>
                      <div>
                        <p className="font-bold text-slate-800">{user.name}</p>
                        <p className="text-[11px] text-slate-500" dir="ltr">
                          {user.email}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`chip ${
                        user.role === "admin"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {user.role === "admin" ? "أدمن" : "طالب"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{TRACK_LABELS[user.track] ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {attemptCount}
                    {lastAttempt && (
                      <span className="block text-[10px] text-slate-400">
                        آخرها {formatDate(lastAttempt)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`chip ${
                        average >= 70
                          ? "bg-emerald-50 text-emerald-700"
                          : average >= 40
                            ? "bg-amber-50 text-amber-700"
                            : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {average}%
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{mistakeCount}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDate(user.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
