"use client";

import { useState } from "react";
import QuizRunner, { type QuizQuestion } from "./QuizRunner";

export default function AiExamPanel({
  subjectId,
  lessonId = null,
  subjectName,
}: {
  subjectId: string;
  lessonId?: string | null;
  subjectName: string;
}) {
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [meta, setMeta] = useState<string>("");
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [count, setCount] = useState(7);

  async function generate() {
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/ai/exam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectId, lessonId, count }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        error?: string;
        questions?: QuizQuestion[];
        cached: boolean;
        mode: "ai" | "local" | "unavailable";
        provider: "gemini" | "openrouter" | "local" | null;
        model: string;
        notice?: string | null;
      };
      if (!data.ok || !data.questions?.length) {
        setError(data.error ?? "تعذّر توليد الامتحان، حاول مرة أخرى");
        return;
      }
      setQuestions(data.questions);
      const providerLabel =
        data.mode === "unavailable"
          ? "⏳ المزودون مشغولون"
          : data.provider === "gemini"
            ? "🤖 Google Gemini"
            : data.provider === "openrouter"
              ? "🛰️ OpenRouter"
              : "🧑‍🏫 بنك أسئلة محلي";
      setMeta([providerLabel, data.cached ? "⚡ من الكاش" : "🆕 مولّد الآن"].join(" · "));
      if (data.notice) setNotice(data.notice);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  if (questions) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-50 px-4 py-2.5 text-xs font-semibold text-brand-800">
          <span>امتحان AI — {subjectName} · {questions.length} أسئلة مع الشرح</span>
          <span className="text-brand-600">{meta}</span>
        </div>
        {notice && (
          <p className="rounded-xl bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800">
            {notice} — تم استخدام بنك الأسئلة المحلي بدلًا من التوليد.
          </p>
        )}
        <QuizRunner
          questions={questions}
          subjectId={subjectId}
          lessonId={lessonId}
          mode="ai-exam"
          headline="امتحان AI"
        />
      </div>
    );
  }

  return (
    <div className="card card-pad">
      <h2 className="section-title">🧾 امتحان AI</h2>
      <p className="mt-1 text-sm leading-7 text-slate-600">
        يولّد امتحانًا من {count} أسئلة (اختيار من متعدد + مقالي) من دروس المادة والكتب المرتبطة بها، مع
        شرح كل إجابة بعد التسليم. يبدأ بـ Gemini ثم ينتقل إلى OpenRouter تلقائيًا عند الفشل.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="text-sm font-semibold text-slate-600" htmlFor="exam-count">
          عدد الأسئلة
        </label>
        <select
          id="exam-count"
          className="input w-28"
          value={count}
          onChange={(event) => setCount(Number(event.target.value))}
        >
          {[5, 6, 7, 8, 9, 10].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <button type="button" onClick={generate} className="btn-primary" disabled={loading}>
          {loading ? "جارٍ توليد الامتحان…" : "توليد امتحان الآن"}
        </button>
      </div>
      {error && <p className="mt-2 text-xs font-semibold text-rose-600">{error}</p>}
    </div>
  );
}
