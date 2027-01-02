/**
 * إدارة الأدوار — قاعدة البيانات هي مصدر الحقيقة الوحيد.
 *
 * - الدور يُقرأ من عمود `role` في مجموعة `users` ('student' | 'admin').
 * - `ADMIN_EMAIL` مسار استرجاع أولي (Bootstrap) فقط: أي حساب بذلك البريد يُرقّى عند تسجيل الدخول.
 * - كل ترقية/إلغاء تُسجَّل في `admin_audit_log`.
 */
import { uid } from "./crypto";
import { adminAuditLog, getUserById, nowIso, users } from "./db";
import type { AdminAuditAction, AdminAuditEntry, User } from "./types";

export const LAST_ADMIN_ERROR = "لا يمكن إزالة آخر أدمن";

export type RoleChangeOk = {
  ok: true;
  user: User;
  role: "admin" | "student";
  adminCount: number;
  /** هل غيّر الأدمن دوره لنفسه؟ */
  self: boolean;
};

export type RoleChangeError = { ok: false; status: number; error: string };

export type RoleChangeResult = RoleChangeOk | RoleChangeError;

/** عدد الأدمن الحاليين في قاعدة البيانات */
export async function countAdmins(): Promise<number> {
  const all = await users.all();
  return all.filter((user) => user.role === "admin").length;
}

async function writeAudit(
  actorId: string,
  targetUserId: string,
  action: AdminAuditAction,
): Promise<AdminAuditEntry> {
  const entry: AdminAuditEntry = {
    id: uid("aud"),
    actorId,
    targetUserId,
    action,
    createdAt: nowIso(),
  };
  await adminAuditLog.insert(entry);
  return entry;
}

/** ترقية طالب إلى أدمن */
export async function promoteUser(actorId: string, targetUserId: string): Promise<RoleChangeResult> {
  const target = await getUserById(targetUserId);
  if (!target) return { ok: false, status: 404, error: "المستخدم غير موجود" };
  if (target.role === "admin") {
    return { ok: false, status: 409, error: "هذا المستخدم أدمن بالفعل" };
  }

  const updated = await users.update(target.id, { role: "admin" });
  if (!updated) return { ok: false, status: 404, error: "المستخدم غير موجود" };

  await writeAudit(actorId, target.id, "promote");
  return {
    ok: true,
    user: updated,
    role: "admin",
    adminCount: await countAdmins(),
    self: actorId === target.id,
  };
}

/** إلغاء صلاحية الأدمن (لا يمكن إزالة آخر أدمن) */
export async function demoteUser(actorId: string, targetUserId: string): Promise<RoleChangeResult> {
  const target = await getUserById(targetUserId);
  if (!target) return { ok: false, status: 404, error: "المستخدم غير موجود" };
  if (target.role !== "admin") {
    return { ok: false, status: 409, error: "هذا المستخدم ليس أدمن" };
  }

  const admins = await countAdmins();
  if (admins <= 1) return { ok: false, status: 409, error: LAST_ADMIN_ERROR };

  const updated = await users.update(target.id, { role: "student" });
  if (!updated) return { ok: false, status: 404, error: "المستخدم غير موجود" };

  await writeAudit(actorId, target.id, "demote");
  return {
    ok: true,
    user: updated,
    role: "student",
    adminCount: admins - 1,
    self: actorId === target.id,
  };
}

/**
 * استرجاع أولي (Bootstrap) عند تسجيل الدخول:
 * إن كان بريد المستخدم مطابقًا لـ ADMIN_EMAIL ودوره ليس أدمن → يُرقّى ويُحدَّث في قاعدة البيانات.
 * (البريد يُقرأ من متغير البيئة فقط — لا قيمة مكتوبة في الكود)
 */
export async function bootstrapAdminByEmail(user: User, adminEmail: string): Promise<User> {
  if (!adminEmail || user.role === "admin") return user;
  if (user.email.trim().toLowerCase() !== adminEmail) return user;

  const updated = await users.update(user.id, { role: "admin" });
  if (!updated) return user;
  await writeAudit("system", user.id, "promote");
  return updated;
}

/** آخر ٢٠ عملية في السجل (للأدمن) */
export async function recentRoleChanges(): Promise<AdminAuditEntry[]> {
  const rows = await adminAuditLog.all();
  return [...rows].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 20);
}
