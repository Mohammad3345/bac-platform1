import Link from "next/link";
import RoleManager, { type RoleRow } from "@/components/admin/RoleManager";
import StatCard from "@/components/StatCard";
import { requireAdmin } from "@/lib/auth";
import { getConfig } from "@/lib/config";
import { getUserById, users } from "@/lib/db";
import { countAdmins, recentRoleChanges } from "@/lib/roles";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

const ACTION_LABEL: Record<string, string> = {
  promote: "ترقية إلى أدمن",
  demote: "إلغاء صلاحية الأدمن",
};

export default async function AdminRolesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  // حماية من قاعدة البيانات أولًا (قبل أي قراءة بيانات)
  const current = await requireAdmin();

  const [{ q }, allUsers, adminCount, audit] = await Promise.all([
    searchParams,
    users.all(),
    countAdmins(),
    recentRoleChanges(),
  ]);

  const query = (q ?? "").trim().toLowerCase();
  const filtered = (query
    ? allUsers.filter(
        (user) =>
          user.email.toLowerCase().includes(query) || user.name.toLowerCase().includes(query),
      )
    : allUsers
  ).sort((a, b) => {
    if (a.role !== b.role) return a.role === "admin" ? -1 : 1;
    return a.createdAt < b.createdAt ? 1 : -1;
  });

  const rows: RoleRow[] = filtered.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  }));

  const adminEmailConfigured = getConfig().adminEmail.length > 0;

  // أسماء أصحاب العمليات في السجل
  const actorNames = new Map<string, string>();
  for (const entry of audit) {
    for (const id of [entry.actorId, entry.targetUserId]) {
      if (actorNames.has(id)) continue;
      if (id === "system") {
        actorNames.set(id, "النظام (ADMIN_EMAIL)");
        continue;
      }
      const user = allUsers.find((row) => row.id === id) ?? (await getUserById(id));
      actorNames.set(id, user?.name ?? id);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">إدارة الأدمن</h1>
        <p className="mt-1 max-w-3xl text-sm leading-7 text-slate-500">
          الصلاحيات محفوظة في قاعدة البيانات (عمود <code className="rounded bg-slate-100 px-1">role</code>{" "}
          في جدول المستخدمين) وتُقرأ في كل طلب — فالتغييرات تسري بدون إعادة نشر. لا يمكن إزالة آخر أدمن،
          وكل عملية تُسجَّل في <code className="rounded bg-slate-100 px-1">admin_audit_log</code>.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="إجمالي المستخدمين" value={allUsers.length} icon="👥" />
        <StatCard label="عدد الأدمن" value={adminCount} icon="👑" tone="gold" />
        <StatCard label="طلاب" value={allUsers.length - adminCount} icon="🎓" tone="slate" />
        <StatCard
          label="بريد الأدمن الأساسي"
          value={adminEmailConfigured ? "مضاف ✓" : "غير مضاف"}
          icon="🛡️"
          tone={adminEmailConfigured ? "emerald" : "slate"}
          hint="ADMIN_EMAIL — مسار استرجاع أولي فقط"
        />
      </section>

      <section className="card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">الأدوار</h2>
          <form className="flex items-center gap-2" action="/admin/roles">
            <input
              type="search"
              name="q"
              defaultValue={q ?? ""}
              placeholder="بحث بالبريد أو الاسم…"
              className="input !py-2 text-xs"
            />
            <button type="submit" className="btn-ghost !px-3 !py-2 text-xs">
              بحث
            </button>
            {query && (
              <Link href="/admin/roles" className="text-xs font-semibold text-slate-500 hover:underline">
                مسح
              </Link>
            )}
          </form>
        </div>

        <div className="mt-4">
          <RoleManager rows={rows} adminCount={adminCount} currentUserId={current.id} />
        </div>
      </section>

      <section className="card card-pad">
        <h2 className="section-title">سجل عمليات الأدوار</h2>
        <p className="mt-1 text-xs text-slate-500">
          آخر {audit.length} عملية ترقية/إلغاء — يُسجَّل من قام بها، وعلى من، والتاريخ.
        </p>

        {audit.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">لا توجد عمليات مسجّلة بعد.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[600px] text-start text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-start font-semibold">الوقت</th>
                  <th className="px-3 py-2 text-start font-semibold">العملية</th>
                  <th className="px-3 py-2 text-start font-semibold">المستخدم</th>
                  <th className="px-3 py-2 text-start font-semibold">بواسطة</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((entry) => (
                  <tr key={entry.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 text-[11px] text-slate-500">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="px-3 py-2 text-xs font-semibold">
                      <span
                        className={
                          entry.action === "promote" ? "text-emerald-700" : "text-rose-700"
                        }
                      >
                        {ACTION_LABEL[entry.action] ?? entry.action}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-700">
                      {actorNames.get(entry.targetUserId) ?? entry.targetUserId}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-500">
                      {actorNames.get(entry.actorId) ?? entry.actorId}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
