import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { submitAttempt, type SubmitItem } from "@/lib/learning";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "يجب تسجيل الدخول أولًا" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      subjectId?: string;
      lessonId?: string | null;
      mode?: string;
      items?: SubmitItem[];
    };

    const subjectId = String(body.subjectId ?? "");
    if (!subjectId) {
      return NextResponse.json({ ok: false, error: "المادة غير محددة" }, { status: 400 });
    }
    const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
    if (items.length === 0) {
      return NextResponse.json({ ok: false, error: "لا توجد إجابات لتسليمها" }, { status: 400 });
    }

    const mode =
      body.mode === "ai-exam" || body.mode === "lesson" || body.mode === "quick"
        ? body.mode
        : "quick";

    const result = await submitAttempt(user.id, {
      subjectId,
      lessonId: body.lessonId ?? null,
      mode,
      items: items.map((item) => ({
        questionId: String(item.questionId ?? ""),
        chosenIndex:
          typeof item.chosenIndex === "number" && Number.isFinite(item.chosenIndex)
            ? item.chosenIndex
            : null,
        essayAnswer: typeof item.essayAnswer === "string" ? item.essayAnswer : "",
      })),
    });

    return NextResponse.json({
      ok: true,
      attempt: result.attempt,
      newMistakes: result.newMistakes,
      correctedMistakes: result.correctedMistakes,
    });
  } catch (error) {
    console.error("[quiz/submit]", error);
    return NextResponse.json({ ok: false, error: "تعذّر تصحيح المحاولة" }, { status: 500 });
  }
}
