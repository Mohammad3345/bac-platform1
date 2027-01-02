import { NextResponse, type NextRequest } from "next/server";
import { getConfig } from "@/lib/config";
import { SESSION_COOKIE_NAME, isAdminPayload, verifySessionEdge } from "@/lib/edge-auth";

/**
 * بوابة صامتة لمنطقة الأدمن على مستوى الحافة (Edge):
 * أي طلب إلى /admin/* أو /api/admin/* من غير أدمن يُرَدّ بـ 404 قبل أي رسم للصفحة،
 * فلا يتسرّب حتى عنوان الصفحة أو محتواها في حمولة الـ RSC.
 *
 * - غير مسجّل / جلسة غير صالحة / طالب → 404 (بدون 403 وبدون تحويل إلى /login).
 * - الأدمن → يمرّ، ثم يتحقق السيرفر مرة أخرى في app/admin/layout.tsx (requireAdmin).
 */
export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};

/** مسار غير موجود إطلاقًا — إعادة الكتابة إليه تُنتج صفحة 404 العادية بحالة 404 */
const HIDDEN_PATH = "/__not_found__";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/admin");
  const config = getConfig();

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const payload = await verifySessionEdge(token, config.jwtSecret);
  const admin = isAdminPayload(payload, config.adminEmail);

  if (admin) return NextResponse.next();

  // API خاص بالأدمن → 404 بصيغة JSON
  if (isApi) {
    return NextResponse.json({ ok: false, error: "Not Found" }, { status: 404 });
  }

  // صفحة أدمن → صفحة 404 العادية (بدون أي كشف لوجود اللوحة)
  const url = request.nextUrl.clone();
  url.pathname = HIDDEN_PATH;
  url.search = "";
  return NextResponse.rewrite(url);
}
