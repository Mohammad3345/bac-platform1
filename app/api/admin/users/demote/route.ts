import { NextResponse } from "next/server";
import { getCurrentUser, isAdminUser } from "@/lib/auth";
import { demoteUser } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/admin/users/demote — إلغاء صلاحية الأدمن (أدمن فقط، وإلا 404) */
export async function POST(request: Request) {
  // فحص الدور من قاعدة البيانات في كل طلب — غير الأدمن يحصل على 404 صامت
  const actor = await getCurrentUser();
  if (!isAdminUser(actor)) {
    return NextResponse.json({ ok: false, error: "Not Found" }, { status: 404 });
  }

  let userId = "";
  try {
    const body = (await request.json()) as { userId?: string };
    userId = String(body.userId ?? "").trim();
  } catch {
    userId = "";
  }
  if (!userId) {
    return NextResponse.json({ ok: false, error: "معرّف المستخدم مطلوب" }, { status: 400 });
  }

  const result = await demoteUser(actor!.id, userId);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    ok: true,
    role: result.role,
    adminCount: result.adminCount,
    self: result.self,
    message: `تم إلغاء صلاحية الأدمن عن ${result.user.name}`,
  });
}
