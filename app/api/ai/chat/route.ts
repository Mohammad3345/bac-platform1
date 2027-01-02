import { NextResponse } from "next/server";
import { chatWithTeacher } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth";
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
    const body = (await request.json()) as {
      lessonId?: string;
      subjectId?: string;
      question?: string;
    };

    const question = String(body.question ?? "").trim().slice(0, 1200);
    if (question.length < 2) {
      return NextResponse.json({ ok: false, error: "اكتب سؤالًا أوضح من فضلك" }, { status: 400 });
    }

    const lesson = body.lessonId ? await lessons.byId(String(body.lessonId)) : null;
    const subjectId = body.subjectId ?? lesson?.subjectId ?? null;
    const relatedBooks = subjectId ? await booksForSubject(subjectId) : [];

    const result = await chatWithTeacher({
      userId: user.id,
      subjectId,
      lesson,
      books: relatedBooks,
      question,
    });

    return NextResponse.json({
      ok: true,
      text: result.text,
      cached: result.cached,
      mode: result.mode,
      provider: result.provider,
      model: result.model,
      notice: result.notice ?? null,
    });
  } catch (error) {
    console.error("[ai/chat]", error);
    return NextResponse.json({ ok: false, error: "تعذّر الحصول على رد من المساعد" }, { status: 500 });
  }
}
