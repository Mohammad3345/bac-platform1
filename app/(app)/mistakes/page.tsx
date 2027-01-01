import Link from "next/link";
import MistakeCards, { type MistakeCard } from "@/components/MistakeCards";
import StatCard from "@/components/StatCard";
import { requireUser } from "@/lib/auth";
import { mistakesForUser, subjects } from "@/lib/db";
import { isDueToday } from "@/lib/learning";

export const metadata = { title: "دفتر الأخطاء | منصة البكالوريا" };
export const dynamic = "force-dynamic";

export default async function MistakesPage() {
  const user = await requireUser();
  const [userMistakes, allSubjects] = await Promise.all([mistakesForUser(user.id), subjects.all()]);
  const subjectName = new Map(allSubjects.map((subject) => [subject.id, subject.name]));

  const cards: MistakeCard[] = userMistakes.map((mistake) => ({
    id: mistake.id,
    prompt: mistake.prompt,
    concept: mistake.concept,
    explanation: mistake.explanation,
    options: mistake.options,
    correctIndex: mistake.correctIndex,
    wrongCount: mistake.wrongCount,
    reviewStage: mistake.reviewStage,
    nextReviewAt: mistake.nextReviewAt,
    due: !mistake.mastered && isDueToday(mistake.nextReviewAt),
    mastered: mistake.mastered,
    subjectName: subjectName.get(mistake.subjectId) ?? "مادة",
  }));

  // المستحق أولًا ثم غير المتقن ثم المتقن
  cards.sort((a, b) => {
    if (a.due !== b.due) return a.due ? -1 : 1;
    if (a.mastered !== b.mastered) return a.mastered ? 1 : -1;
    return new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime();
  });

  const dueCount = cards.filter((card) => card.due).length;
  const activeCount = cards.filter((card) => !card.mastered).length;
  const masteredCount = cards.filter((card) => card.mastered).length;

  return (
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">📕 دفتر الأخطاء</h1>
          <p className="mt-1 max-w-2xl text-sm leading-7 text-slate-500">
            كل سؤال تخطئ فيه يُسجَّل تلقائيًا مع المفهوم والشرح، ويعود لك بمراجعة متباعدة (١ → ٢ → ٤ → ٧
            → ١٤ → ٣٠ يومًا) حتى تتقنه فعليًا.
          </p>
        </div>
        <Link href="/dashboard" className="btn-ghost w-fit">
          ← لوحتي
        </Link>
      </header>

      <section className="grid grid-cols-3 gap-3">
        <StatCard label="مستحق اليوم" value={dueCount} icon="⏰" tone="gold" />
        <StatCard label="تحت المراجعة" value={activeCount} icon="📌" tone="rose" />
        <StatCard label="تم إتقانه" value={masteredCount} icon="✅" tone="emerald" />
      </section>

      <MistakeCards cards={cards} />
    </div>
  );
}
