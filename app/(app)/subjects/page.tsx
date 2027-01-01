import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { books, lessons, questions, subjects } from "@/lib/db";
import { trackInfo } from "@/lib/tracks";
import type { Subject } from "@/lib/types";

export const metadata = { title: "المواد | منصة البكالوريا" };
export const dynamic = "force-dynamic";

const CATEGORY_LABEL: Record<string, string> = {
  core: "مواد أساسية — للجميع",
  track: "مواد التخصص — حسب مسارك",
  general: "مادة عامة",
};

export default async function SubjectsPage() {
  const user = await requireUser();
  const [allSubjects, allLessons, allQuestions, allBooks] = await Promise.all([
    subjects.all(),
    lessons.all(),
    questions.all(),
    books.all(),
  ]);

  const visible = allSubjects
    .filter(
      (subject) =>
        subject.category !== "track" ||
        subject.tracks.length === 0 ||
        subject.tracks.includes(user.track),
    )
    .sort((a, b) => a.order - b.order);

  const grouped: { key: Subject["category"]; items: Subject[] }[] = [
    { key: "core", items: visible.filter((subject) => subject.category === "core") },
    { key: "track", items: visible.filter((subject) => subject.category === "track") },
    { key: "general", items: visible.filter((subject) => subject.category === "general") },
  ].filter((group) => group.items.length > 0) as { key: Subject["category"]; items: Subject[] }[];

  const track = trackInfo(user.track);

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">المواد الدراسية</h1>
          <p className="mt-1 text-sm text-slate-500">
            {track ? `تُعرض لك مواد مسار ${track.name} + المواد الأساسية والعامة.` : "كل المواد المتاحة."}
          </p>
        </div>
        <Link href="/dashboard" className="btn-ghost w-fit">
          ← لوحتي
        </Link>
      </header>

      {grouped.map((group) => (
        <section key={group.key}>
          <h2 className="mb-3 font-display text-lg font-bold text-slate-800">
            {CATEGORY_LABEL[group.key]}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((subject) => {
              const lessonCount = allLessons.filter((lesson) => lesson.subjectId === subject.id).length;
              const questionCount = allQuestions.filter(
                (question) => question.subjectId === subject.id,
              ).length;
              const bookCount = allBooks.filter((book) => book.subjectId === subject.id).length;

              return (
                <Link
                  key={subject.id}
                  href={`/subjects/${subject.slug}`}
                  className="card card-pad group transition hover:-translate-y-0.5 hover:shadow-glow"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="flex h-12 w-12 items-center justify-center rounded-2xl text-2xl"
                      style={{ backgroundColor: `${subject.color}18`, color: subject.color }}
                    >
                      {subject.emoji}
                    </span>
                    <span className="chip bg-slate-100 text-slate-500">{questionCount} سؤال</span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-bold text-slate-900 group-hover:text-brand-700">
                    {subject.name}
                  </h3>
                  <p className="mt-1 text-sm leading-7 text-slate-600">{subject.description}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="chip bg-brand-50 text-brand-700">{lessonCount} درس</span>
                    <span className="chip bg-slate-100 text-slate-600">{bookCount} كتاب</span>
                    <span className="chip bg-amber-50 text-amber-700">اختبار فوري</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
