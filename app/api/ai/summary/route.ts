import { NextResponse } from "next/server";
import { summarizeLesson } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth";
import { BUSY_MESSAGE } from "@/lib/config";
import { booksForSubject, lessons } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "يجب تسجيل الدخول أولًا" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { lessonId?: string };
    const lessonId = String(body.lessonId ?? "");
    const lesson = lessonId ? await lessons.byId(lessonId) : null;
    if (!lesson) {
      return NextResponse.json({ ok: false, error: "الدرس غير موجود" }, { status: 404 });
    }

    const relatedBooks = await booksForSubject(lesson.subjectId);
    const result = await summarizeLesson({ userId: user.id, lesson, books: relatedBooks });

    return NextResponse.json({
      ok: true,
      points: result.points,
      terms: result.terms,
      cached: result.cached,
      mode: result.mode,
      provider: result.provider,
      model: result.model,
      // عند فشل كل المزودين نعرض التلخيص المحلي مع تنبيه مهذّب للطالب
      notice: result.notice ?? (result.unavailable ? BUSY_MESSAGE : null),
    });
  } catch (error) {
    console.error("[ai/summary]", error);
    return NextResponse.json({ ok: false, error: "تعذّر تلخيص الدرس" }, { status: 500 });
  }
}
