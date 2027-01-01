import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { reviewMistakeCard } from "@/lib/learning";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "يجب تسجيل الدخول أولًا" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { mistakeId?: string; knewIt?: boolean };
    const updated = await reviewMistakeCard(user.id, String(body.mistakeId ?? ""), Boolean(body.knewIt));
    if (!updated) {
      return NextResponse.json({ ok: false, error: "البطاقة غير موجودة" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, mistake: updated });
  } catch (error) {
    console.error("[mistakes/review]", error);
    return NextResponse.json({ ok: false, error: "تعذّر تحديث البطاقة" }, { status: 500 });
  }
}
