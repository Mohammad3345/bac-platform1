"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

export type QuizQuestion = {
  id: string;
  prompt: string;
  options: string[];
  type: "mcq" | "essay";
  concept: string;
};

type GradedQuestion = {
  questionId: string | null;
  prompt: string;
  options: string[];
  correctIndex: number | null;
  chosenIndex: number | null;
  isCorrect: boolean;
  explanation: string;
  concept: string;
  type: "mcq" | "essay";
  essayAnswer?: string;
};

type Result = {
  attempt: {
    id: string;
    score: number;
    total: number;
    questions: GradedQuestion[];
  };
  newMistakes: number;
  correctedMistakes: number;
};

export default function QuizRunner({
  questions,
  subjectId,
  lessonId = null,
  mode = "quick",
  headline,
}: {
  questions: QuizQuestion[];
  subjectId: string;
  lessonId?: string | null;
  mode?: "quick" | "ai-exam" | "lesson";
  headline?: string;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [essays, setEssays] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const mcqCount = useMemo(() => questions.filter((q) => q.type === "mcq").length, [questions]);
  const answeredCount = Object.keys(answers).length;

  async function submit() {
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/quiz/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectId,
          lessonId,
          mode,
          items: questions.map((question) => ({
            questionId: question.id,
            chosenIndex: answers[question.id] ?? null,
            essayAnswer: essays[question.id] ?? "",
          })),
        }),
      });
      const data = (await response.json()) as { ok: boolean; error?: string } & Result;
      if (!data.ok) {
        setError(data.error ?? "تعذّر إرسال إجاباتك");
        return;
      }
      setResult({ attempt: data.attempt, newMistakes: data.newMistakes, correctedMistakes: data.correctedMistakes });
      router.refresh();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("تعذّر الاتصال بالخادم، حاول مرة أخرى");
    } finally {
      setLoading(false);
    }
  }

  if (result) {
    const percent = result.attempt.total
      ? Math.round((result.attempt.score / result.attempt.total) * 100)
      : 0;
    return (
      <div className="space-y-4">
        <div className="card card-pad text-center">
          <p className="text-sm font-semibold text-slate-500">نتيجتك</p>
          <p className="mt-1 font-display text-4xl font-black text-slate-900">
            {result.attempt.score}
            <span className="text-lg text-slate-400"> / {result.attempt.total}</span>
          </p>
          <p
            className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-bold ${
              percent >= 70
                ? "bg-emerald-50 text-emerald-700"
                : percent >= 40
                  ? "bg-amber-50 text-amber-700"
                  : "bg-rose-50 text-rose-700"
            }`}
          >
            نسبة الإصابة {percent}%
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
            {result.newMistakes > 0 && (
              <span className="chip bg-rose-50 text-rose-700">
                + {result.newMistakes} سؤال أُضيف لدفتر الأخطاء
              </span>
            )}
            {result.correctedMistakes > 0 && (
              <span className="chip bg-emerald-50 text-emerald-700">
                {result.correctedMistakes} سؤال راجعته بنجاح
              </span>
            )}
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href="/mistakes" className="btn-primary">
              دفتر الأخطاء
            </Link>
            <button type="button" className="btn-ghost" onClick={() => window.location.reload()}>
              اختبار جديد
            </button>
            <Link href="/dashboard" className="btn-soft">
              لوحتي
            </Link>
          </div>
        </div>

        <div className="space-y-3">
          {result.attempt.questions.map((question, index) => (
            <div key={`${question.questionId}-${index}`} className="card card-pad">
              <div className="flex items-start justify-between gap-3">
                <p className="font-bold text-slate-900">
                  <span className="me-1 text-slate-400">{index + 1}.</span>
                  {question.prompt}
                </p>
                {question.type === "essay" ? (
                  <span className="chip shrink-0 bg-brand-50 text-brand-700">مقالي</span>
                ) : (
                  <span
                    className={`chip shrink-0 ${
                      question.isCorrect ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {question.isCorrect ? "صحيحة" : "خطأ"}
                  </span>
                )}
              </div>

              {question.type === "essay" ? (
                <div className="mt-2 space-y-2 text-sm">
                  <p className="rounded-xl bg-slate-50 px-3 py-2 text-slate-600">
                    <span className="font-bold text-slate-700">إجابتك: </span>
                    {question.essayAnswer?.trim() || "لم تكتب إجابة."}
                  </p>
                  <p className="rounded-xl bg-emerald-50/70 px-3 py-2 text-emerald-800">
                    <span className="font-bold">عناصر الإجابة النموذجية: </span>
                    {question.explanation}
                  </p>
                </div>
              ) : (
                <>
                  <ul className="mt-2 space-y-1.5">
                    {question.options.map((option, optionIndex) => {
                      const isCorrect = optionIndex === question.correctIndex;
                      const isChosen = optionIndex === question.chosenIndex;
                      return (
                        <li
                          key={`${option}-${optionIndex}`}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${
                            isCorrect
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : isChosen
                                ? "border-rose-200 bg-rose-50 text-rose-800"
                                : "border-slate-200 bg-white text-slate-600"
                          }`}
                        >
                          <span>{option}</span>
                          {isCorrect && <span className="text-xs font-bold">الإجابة الصحيحة</span>}
                          {!isCorrect && isChosen && <span className="text-xs font-bold">اختيارك</span>}
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-2 rounded-xl bg-brand-50/70 px-3 py-2 text-sm leading-7 text-brand-900">
                    <span className="font-bold">الشرح: </span>
                    {question.explanation}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">المفهوم: {question.concept}</p>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {headline && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">{headline}</h2>
          <span className="chip bg-slate-100 text-slate-600">
            {answeredCount} / {questions.length} تمت الإجابة
          </span>
        </div>
      )}

      {questions.map((question, index) => (
        <div key={question.id} className="card card-pad">
          <div className="flex items-start justify-between gap-3">
            <p className="font-bold leading-7 text-slate-900">
              <span className="me-1 text-slate-400">{index + 1}.</span>
              {question.prompt}
            </p>
            {question.type === "essay" && (
              <span className="chip shrink-0 bg-brand-50 text-brand-700">مقالي</span>
            )}
          </div>

          {question.type === "essay" ? (
            <textarea
              className="input mt-3 min-h-24"
              placeholder="اكتب إجابتك هنا (لن تُصحَّح آليًا، لكنك سترى عناصر الإجابة بعد التسليم)…"
              value={essays[question.id] ?? ""}
              onChange={(event) =>
                setEssays((previous) => ({ ...previous, [question.id]: event.target.value }))
              }
            />
          ) : (
            <div className="mt-3 grid gap-2">
              {question.options.map((option, optionIndex) => {
                const chosen = answers[question.id] === optionIndex;
                return (
                  <button
                    key={`${question.id}-${optionIndex}`}
                    type="button"
                    onClick={() =>
                      setAnswers((previous) => ({ ...previous, [question.id]: optionIndex }))
                    }
                    className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-start text-sm transition ${
                      chosen
                        ? "border-brand-500 bg-brand-50 font-semibold text-brand-900 ring-2 ring-brand-100"
                        : "border-slate-200 bg-white text-slate-700 hover:border-brand-200 hover:bg-brand-50/40"
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        chosen ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {["أ", "ب", "ج", "د", "هـ", "و"][optionIndex] ?? optionIndex + 1}
                    </span>
                    {option}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ))}

      {error && (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p>
      )}

      <div className="sticky bottom-0 z-10 -mx-1 border-t border-slate-200 bg-white/90 px-1 py-3 backdrop-blur">
        <button type="button" onClick={submit} className="btn-primary w-full py-3" disabled={loading}>
          {loading ? "جارٍ التصحيح…" : `تسليم الإجابة (${mcqCount} سؤال اختيار من متعدد)`}
        </button>
      </div>
    </div>
  );
}
