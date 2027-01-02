"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export type RoleRow = {
  id: string;
  name: string;
  email: string;
  role: "student" | "admin";
  createdAt: string;
};

type Notice = { kind: "ok" | "error"; text: string } | null;

export default function RoleManager({
  rows,
  adminCount,
  currentUserId,
}: {
  rows: RoleRow[];
  adminCount: number;
  currentUserId: string;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<Notice>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function changeRole(userId: string, action: "promote" | "demote") {
    setBusyId(userId);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/users/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        error?: string;
        message?: string;
        self?: boolean;
      };

      if (!data.ok) {
        setNotice({ kind: "error", text: data.error ?? "تعذّرت العملية" });
        router.refresh();
        return;
      }

      setNotice({ kind: "ok", text: data.message ?? "تم التحديث" });

      // الأدمن ألغى صلاحية نفسه → يعود فورًا إلى واجهة الطالب
      if (data.self && action === "demote") {
        router.replace("/dashboard");
        router.refresh();
        return;
      }

      router.refresh();
    } catch {
      setNotice({ kind: "error", text: "تعذّر الاتصال بالخادم" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      {notice && (
        <p
          className={`rounded-xl px-3 py-2 text-sm font-semibold ${
            notice.kind === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
          }`}
        >
          {notice.text}
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-start text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 text-start font-semibold">الاسم</th>
              <th className="px-4 py-3 text-start font-semibold">البريد</th>
              <th className="px-4 py-3 text-start font-semibold">الدور الحالي</th>
              <th className="px-4 py-3 text-start font-semibold">تاريخ التسجيل</th>
              <th className="px-4 py-3 text-start font-semibold">الإجراء</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-500">
                  لا يوجد مستخدم مطابق للبحث.
                </td>
              </tr>
            )}

            {rows.map((row) => {
              const isAdmin = row.role === "admin";
              const lastAdmin = isAdmin && adminCount <= 1;
              const isSelf = row.id === currentUserId;

              return (
                <tr key={row.id} className="border-t border-slate-100">
                  <td className="px-4 py-3">
                    <span className="font-semibold text-slate-800">{row.name}</span>
                    {isSelf && <span className="chip ms-2 bg-brand-50 text-brand-700">أنت</span>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500" dir="ltr">
                    {row.email}
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin ? (
                      <span className="chip bg-amber-50 text-amber-700">👑 أدمن</span>
                    ) : (
                      <span className="chip bg-slate-100 text-slate-600">🎓 طالب</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(row.createdAt).toLocaleDateString("ar-EG", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin ? (
                      lastAdmin ? (
                        <span className="text-[11px] font-semibold text-rose-600">
                          لا يمكن إزالة آخر أدمن
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === row.id}
                          onClick={() => changeRole(row.id, "demote")}
                          className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                        >
                          {busyId === row.id ? "جارٍ…" : "إلغاء صلاحية الأدمن"}
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === row.id}
                        onClick={() => changeRole(row.id, "promote")}
                        className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                      >
                        {busyId === row.id ? "جارٍ…" : "ترقية إلى أدمن"}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-6 text-slate-500">
        الدور يُقرأ من قاعدة البيانات في كل طلب. الترقية تسري فورًا (يفتح المستخدم{" "}
        <code className="rounded bg-white px-1">/admin</code> مباشرة)، وإلغاء الصلاحية يسري فورًا أيضًا
        فتصبح محاولة فتح <code className="rounded bg-white px-1">/admin</code> صفحة 404 عادية.
      </p>
    </div>
  );
}
