import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getConfig } from "./config";
import { hashPassword, signToken, uid, verifyPassword, verifyToken } from "./crypto";
import { DEMO_STUDENT_EMAIL, ensureSeeded, getUserByEmail, getUserById, nowIso, users } from "./db";
import { bootstrapAdminByEmail } from "./roles";
import type { TrackId, User } from "./types";

export const SESSION_COOKIE = "bac_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

export const TRACK_IDS: TrackId[] = ["medicine", "engineering", "business", "arts"];

export function isTrackId(value: string): value is TrackId {
  return (TRACK_IDS as string[]).includes(value);
}

export type PublicUser = Omit<User, "passwordHash">;

export function toPublicUser(user: User): PublicUser {
  const { passwordHash: _passwordHash, ...rest } = user;
  return rest;
}

/** إنشاء/تحديث الكوكيز — يعمل داخل Server Action أو Route Handler فقط */
export async function createSession(user: User): Promise<void> {
  const token = signToken(
    { sub: user.id, email: user.email, role: user.role },
    getConfig().jwtSecret,
    SESSION_TTL_SECONDS,
  );
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: getConfig().isProd,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export const getCurrentUser = cache(async (): Promise<User | null> => {
  try {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const payload = verifyToken(token, getConfig().jwtSecret);
    if (!payload?.sub) return null;
    await ensureSeeded();
    return await getUserById(payload.sub);
  } catch {
    return null;
  }
});

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * هل هذا المستخدم أدمن؟
 * القرار من قاعدة البيانات فقط: العمود `role` في مجموعة users.
 * (ADMIN_EMAIL مسار استرجاع أولي يُرقّي الحساب عند تسجيل الدخول، ولا يُستخدم كتفويض مباشر)
 */
export function isAdminUser(user: User | null | undefined): boolean {
  return user?.role === "admin";
}

/**
 * حماية مسار /admin وكل Server Actions الخاصة به على السيرفر:
 * غير المسجّل أو غير الأدمن يحصل على 404 (بدون كشف وجود اللوحة أو رسالة «غير مصرح»).
 */
export async function requireAdmin(): Promise<User> {
  const user = await getCurrentUser();
  if (!user || !isAdminUser(user)) notFound();
  return user;
}

/* ------------------------------ التسجيل والدخول ------------------------------ */

export type AuthResult = { ok: true; user: User } | { ok: false; error: string; field?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  track: string;
}): Promise<AuthResult> {
  await ensureSeeded();
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  const track = input.track;

  if (name.length < 3) return { ok: false, error: "الاسم يجب أن يكون ٣ أحرف على الأقل", field: "name" };
  if (!EMAIL_RE.test(email)) return { ok: false, error: "البريد الإلكتروني غير صالح", field: "email" };
  if (password.length < 6)
    return { ok: false, error: "كلمة المرور يجب أن تكون ٦ أحرف على الأقل", field: "password" };
  if (!isTrackId(track)) return { ok: false, error: "يجب اختيار المسار الدراسي", field: "track" };

  const existing = await getUserByEmail(email);
  if (existing) return { ok: false, error: "هذا البريد مسجّل بالفعل، جرّب تسجيل الدخول", field: "email" };

  const user: User = {
    id: uid("usr"),
    name,
    email,
    passwordHash: hashPassword(password),
    // الدور الافتراضي طالب — الترقية عبر لوحة الأدمن أو مسار الاسترجاع عند الدخول
    role: "student",
    track: track as TrackId,
    createdAt: nowIso(),
    lastLoginAt: nowIso(),
  };

  await users.insert(user);
  // نفس مسار الاسترجاع الأولي عند التسجيل (إن كان البريد = ADMIN_EMAIL)
  const bootstrapped = await bootstrapAdminByEmail(user, getConfig().adminEmail);
  await createSession(bootstrapped);
  return { ok: true, user: bootstrapped };
}

export async function loginUser(email: string, password: string): Promise<AuthResult> {
  await ensureSeeded();
  const target = email.trim().toLowerCase();
  if (!target) return { ok: false, error: "أدخل البريد الإلكتروني", field: "email" };

  const user = await getUserByEmail(target);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return {
      ok: false,
      error:
        "بيانات الدخول غير صحيحة. إن كنت تجرّب المنصة استخدم الحساب التجريبي الموضح في الأسفل.",
      field: "password",
    };
  }

  // مسار الاسترجاع الأولي: بريد = ADMIN_EMAIL → ترقية تلقائية عند كل دخول (مع تسجيلها في السجل)
  const bootstrapped = await bootstrapAdminByEmail(user, getConfig().adminEmail);
  const updated = (await users.update(bootstrapped.id, { lastLoginAt: nowIso() })) ?? bootstrapped;

  // الجلسة تُبنى بالدور المحدَّث من قاعدة البيانات
  await createSession(updated);
  return { ok: true, user: updated };
}

export const DEMO_CREDENTIALS = {
  studentEmail: DEMO_STUDENT_EMAIL,
  studentPassword: "Student@123",
};
