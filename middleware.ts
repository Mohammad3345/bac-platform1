import { NextResponse, type NextRequest } from "next/server";
import { getConfig } from "@/lib/config";
import { SESSION_COOKIE_NAME, verifySessionEdge } from "@/lib/edge-auth";

/**
 * بوابة صامتة على مستوى الحافة (Edge) لمنطقة الأدمن.
 *
 * دورها: منع أي وصول بلا جلسة صالحة قبل رسم الصفحة (404 بدل 403/التحويل)،
 * فلا يتسرّب عنوان اللوحة أو محتواها لزائر مجهول.
 *
 * ⚠️ قرار «أدمن أم لا» **لا يُتخذ هنا** اعتمادًا على role المخزّن في الجلسة:
 * القرار النهائي من قاعدة البيانات في `requireAdmin()` داخل كل صفحة/Server Action،
 * وفي مسارات `app/api/admin/*`. بذلك لا تهمّ قيمة role القديمة في الجلسة
 * (ترقية أو إلغاء الصلاحية يسريان فورًا).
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

  if (payload) return NextResponse.next();

  // API خاص بالأدمن بلا جلسة → 404 بصيغة JSON
  if (isApi) {
    return NextResponse.json({ ok: false, error: "Not Found" }, { status: 404 });
  }

  // صفحة أدمن بلا جلسة → صفحة 404 العادية (بدون أي كشف لوجود اللوحة)
  const url = request.nextUrl.clone();
  url.pathname = HIDDEN_PATH;
  url.search = "";
  return NextResponse.rewrite(url);
}
