"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export type MistakeCard = {
  id: string;
  prompt: string;
  concept: string;
  explanation: string;
  options: string[];
  correctIndex: number | null;
  wrongCount: number;
  reviewStage: number;
  nextReviewAt: string;
  due: boolean;
  mastered: boolean;
  subjectName: string;
};

const STAGE_LABELS = ["جديد", "١ يوم", "٢ يوم", "٤ أيام", "٧ أيام", "١٤ يوم", "٣٠ يوم"];

export default function MistakeCards({ cards }: { cards: MistakeCard[] }) {
  const router = useRouter();
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [localState, setLocalState] = useState<Record<string, { stage: number; nextReviewAt: string }>>(
    {},
  );

  async function review(id: string, knewIt: boolean) {
    setBusy(id);
    try {
      const response = await fetch("/api/mistakes/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mistakeId: id, knewIt }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        mistake?: { reviewStage: number; nextReviewAt: string };
      };
      if (data.ok && data.mistake) {
        setLocalState((previous) => ({
          ...previous,
          [id]: { stage: data.mistake!.reviewStage, nextReviewAt: data.mistake!.nextReviewAt },
        }));
        router.refresh();
      }
    } finally {
      setBusy(null);
    }
  }

  if (cards.length === 0) {
    return (
      <div className="card card-pad text-center">
        <p className="text-sm text-slate-600">
          دفتر الأخطاء فارغ حتى الآن 🎉 حلّ اختبارًا سريعًا، وكل سؤال تخطئ فيه سيُسجَّل هنا تلقائيًا مع
          الشرح.
        </p>
        <a href="/subjects" className="btn-primary mt-3">
          ابدأ اختبارًا
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {cards.map((card) => {
        const override = localState[card.id];
        const stage = override?.stage ?? card.reviewStage;
        const nextReviewAt = override?.nextReviewAt ?? card.nextReviewAt;
        const isRevealed = revealed[card.id];

        return (
          <div
            key={card.id}
            id={card.id}
            className={`card card-pad ${card.due ? "ring-1 ring-amber-200" : ""}`}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="chip bg-brand-50 text-brand-700">{card.subjectName}</span>
              <span className="chip bg-slate-100 text-slate-600">{card.concept}</span>
              <span className="chip bg-rose-50 text-rose-700">أخطأت {card.wrongCount} مرة</span>
              <span className="chip bg-amber-50 text-amber-700">مرحلة المراجعة: {STAGE_LABELS[stage] ?? stage}</span>
              {card.mastered && <span className="chip bg-emerald-50 text-emerald-700">تم إتقانه ✓</span>}
            </div>

            <p className="mt-2 font-bold leading-7 text-slate-900">{card.prompt}</p>

            {isRevealed && (
              <div className="mt-3 space-y-2">
                <ul className="space-y-1.5">
                  {card.options.map((option, index) => (
                    <li
                      key={index}
                      className={`rounded-lg border px-3 py-1.5 text-sm ${
                        index === card.correctIndex
                          ? "border-emerald-200 bg-emerald-50 font-semibold text-emerald-800"
                          : "border-slate-200 bg-white text-slate-600"
                      }`}
                    >
                      {option}
                    </li>
                  ))}
                </ul>
                <p className="rounded-xl bg-brand-50/70 px-3 py-2 text-sm leading-7 text-brand-900">
                  <span className="font-bold">الشرح: </span>
                  {card.explanation}
                </p>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRevealed((previous) => ({ ...previous, [card.id]: !previous[card.id] }))}
                className="btn-ghost !py-1.5 text-xs"
              >
                {isRevealed ? "إخفاء الإجابة" : "أظهر الإجابة والشرح"}
              </button>
              <button
                type="button"
                onClick={() => review(card.id, true)}
                disabled={busy === card.id}
                className="btn-soft !py-1.5 text-xs"
              >
                ✅ عرفت الإجابة
              </button>
              <button
                type="button"
                onClick={() => review(card.id, false)}
                disabled={busy === card.id}
                className="btn-danger !py-1.5 text-xs"
              >
                🔁 لم أتذكرها
              </button>
              <span className="text-[11px] text-slate-400">
                المراجعة القادمة:{" "}
                {new Date(nextReviewAt).toLocaleDateString("ar-EG", {
                  day: "numeric",
                  month: "long",
                })}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
