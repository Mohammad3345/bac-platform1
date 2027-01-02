/**
 * أدوات جلسة متوافقة مع Edge Runtime (تُستخدم في middleware).
 *
 * ⚠️ لا تستورد هنا أي شيء من `node:crypto` أو `lib/db` — الـ middleware يعمل على Edge.
 * التحقق هنا توقيعي فقط (HS256) ويُستخدم كطبقة أولى صامتة؛ التحقق النهائي من الدور
 * يظل على السيرفر في `lib/auth.ts#requireAdmin` (مع قاعدة البيانات).
 */

/** اسم كوكي الجلسة — مطابق لـ lib/auth.ts */
export const SESSION_COOKIE_NAME = "bac_session";

export type EdgeSessionPayload = {
  sub: string;
  email: string;
  role: string;
  iat: number;
  exp: number;
};

function b64urlToBytes(input: string): Uint8Array {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/** تحقق من توقيع التوكن (HS256) وصلاحيته الزمنية */
export async function verifySessionEdge(
  token: string | undefined,
  secret: string,
): Promise<EdgeSessionPayload | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [head, body, signature] = parts;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      b64urlToBytes(signature) as unknown as BufferSource,
      new TextEncoder().encode(`${head}.${body}`),
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(body))) as EdgeSessionPayload;
    if (!payload?.exp || payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

/** أدمن = role = 'admin' أو بريد مطابق لـ ADMIN_EMAIL */
export function isAdminPayload(
  payload: EdgeSessionPayload | null,
  adminEmail: string,
): boolean {
  if (!payload) return false;
  if (payload.role === "admin") return true;
  const email = (payload.email ?? "").trim().toLowerCase();
  return adminEmail.length > 0 && email === adminEmail;
}
