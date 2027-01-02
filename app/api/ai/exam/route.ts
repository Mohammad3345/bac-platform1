import { NextResponse } from "next/server";
import { generateAiExam, type AiExam, type AiExamQuestion } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth";
import { BUSY_MESSAGE } from "@/lib/config";
import { booksForSubject, lessons, nowIso, questions, subjects } from "@/lib/db";
import { sample, toClientQuestion } from "@/lib/learning";
import { uid } from "@/lib/crypto";
import type { Question } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** امتحان احتياطي مبني على بنك الأسئلة عند غياب مفتاح الذكاء الاصطناعي */
function buildFallbackExam(
  bank: Question[],
  title: string,
  count: number,
): AiExam {
  const mcqPool = bank.filter((question) => question.type === "mcq");
  const picked = sample(mcqPool, Math.max(3, count - 2));

  const mcq: AiExamQuestion[] = picked.map((question) => ({
    type: "mcq",
    prompt: question.prompt,
    options: question.options,
    correctIndex: question.correctIndex,
    explanation: question.explanation,
    concept: question.concept,
  }));

  const essays: AiExamQuestion[] = [
    {
      type: "essay",
      prompt: `اشرح بأسلوبك الفكرة الأساسية في «${title}» مع مثال من الحياة اليومية.`,
      options: [],
      correctIndex: null,
      explanation:
        "الإجابة الجيدة تشمل: تعريف الفكرة، عنصرين أو ثلاثة من عناصر الدرس، ومثالًا تطبيقيًا واحدًا على الأقل.",
      concept: "فهم عام للدرس",
    },
    {
      type: "essay",
      prompt: `اذكر خطأين شائعين في «${title}» وكيف تتجنب كلًا منهما.`,
      options: [],
      correctIndex: null,
      explanation:
        "يُقبل أي خطأين وردا في الدرس مع توضيح طريقة التصحيح، مثل: خلط التعريف بالمثال، أو تجاهل شرط أساسي.",
      concept: "تحليل الأخطاء الشائعة",
    },
  ];

  const questions = [...mcq, ...essays];
  while (questions.filter((question) => question.type === "mcq").length < 5) {
    const extra = mcqPool[questions.length % Math.max(1, mcqPool.length)];
    if (!extra) break;
    questions.push({
      type: "mcq",
      prompt: extra.prompt,
      options: extra.options,
      correctIndex: extra.correctIndex,
      explanation: extra.explanation,
      concept: extra.concept,
    });
  }

  return { questions: questions.slice(0, count) };
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "يجب تسجيل الدخول أولًا" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      subjectId?: string;
      lessonId?: string | null;
      count?: number;
    };

    const subjectId = String(body.subjectId ?? "");
    const subject = subjectId ? (await subjects.all()).find((item) => item.id === subjectId) : null;
    if (!subject) {
      return NextResponse.json({ ok: false, error: "المادة غير موجودة" }, { status: 404 });
    }

    const lesson = body.lessonId ? await lessons.byId(String(body.lessonId)) : null;
    const relatedBooks = await booksForSubject(subject.id);
    const bank = await questions.find((question) => question.subjectId === subject.id);
    const count = Math.min(10, Math.max(5, Number(body.count) || 7));
    const title = lesson?.title ?? subject.name;

    // فضّل أسئلة الدرس المحدد عند بناء الامتحان الاحتياطي
    const scoped = lesson ? bank.filter((question) => question.lessonId === lesson.id) : [];
    const fallbackPool = scoped.length >= 5 ? scoped : bank;
    const fallback = buildFallbackExam(fallbackPool, title, count);

    const exam = await generateAiExam({
      userId: user.id,
      subjectId: subject.id,
      lesson,
      books: relatedBooks,
      count,
      fallback,
    });

    /* --- حفظ أسئلة الامتحان في البنك حتى يكون التصحيح على الخادم --- */
    const existing = await questions.all();
    const byPrompt = new Map(
      existing
        .filter((question) => question.subjectId === subject.id)
        .map((question) => [question.prompt.trim(), question]),
    );
    const persisted: Question[] = [];

    for (const item of exam.questions) {
      const cachedQuestion = byPrompt.get(item.prompt.trim());
      if (cachedQuestion) {
        persisted.push(cachedQuestion);
        continue;
      }
      const row: Question = {
        id: uid("q"),
        subjectId: subject.id,
        lessonId: lesson?.id ?? null,
        type: item.type,
        prompt: item.prompt,
        options: item.options,
        correctIndex: item.correctIndex,
        explanation: item.explanation,
        concept: item.concept || "مفهوم من الدرس",
        difficulty: "medium",
        createdBy: "ai",
        createdAt: nowIso(),
      };
      await questions.insert(row);
      byPrompt.set(row.prompt.trim(), row);
      persisted.push(row);
    }

    return NextResponse.json({
      ok: true,
      questions: persisted.map((question) => toClientQuestion(question)),
      cached: exam.cached,
      mode: exam.mode,
      provider: exam.provider,
      model: exam.model,
      notice: exam.notice ?? (exam.unavailable ? BUSY_MESSAGE : null),
    });
  } catch (error) {
    console.error("[ai/exam]", error);
    return NextResponse.json({ ok: false, error: "تعذّر توليد الامتحان" }, { status: 500 });
  }
}
