import Link from "next/link";
import { notFound } from "next/navigation";
import LessonAssistant from "@/components/LessonAssistant";
import MarkdownLite from "@/components/MarkdownLite";
import { requireUser } from "@/lib/auth";
import {
  booksForSubject,
  getSubjectBySlug,
  lessonsForSubject,
  questionsForLesson,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function LessonPage({
  params,
}: {
  params: Promise<{ slug: string; lessonSlug: string }>;
}) {
  const { slug, lessonSlug } = await params;
  await requireUser();

  const subject = await getSubjectBySlug(slug);
  if (!subject) notFound();

  const subjectLessons = await lessonsForSubject(subject.id);
  const lesson = subjectLessons.find((item) => item.slug === lessonSlug);
  if (!lesson) notFound();

  const [lessonQuestions, subjectBooks] = await Promise.all([
    questionsForLesson(lesson.id),
    booksForSubject(subject.id),
  ]);

  const index = subjectLessons.findIndex((item) => item.id === lesson.id);
  const previous = subjectLessons[index - 1];
  const next = subjectLessons[index + 1];

  return (
    <div className="space-y-6">
      <nav className="text-xs text-slate-400">
        <Link href="/subjects" className="hover:text-brand-700">
          المواد
        </Link>
        <span className="mx-1">/</span>
        <Link href={`/subjects/${subject.slug}`} className="hover:text-brand-700">
          {subject.name}
        </Link>
        <span className="mx-1">/</span>
        <span className="text-slate-600">{lesson.title}</span>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-5">
          <article className="card card-pad">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="chip"
                style={{ backgroundColor: `${subject.color}18`, color: subject.color }}
              >
                {subject.emoji} {subject.name}
              </span>
              <span className="chip bg-slate-100 text-slate-600">
                الدرس {index + 1} من {subjectLessons.length}
              </span>
              <span className="chip bg-brand-50 text-brand-700">{lessonQuestions.length} سؤال</span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-extrabold leading-9 text-slate-900 sm:text-3xl">
              {lesson.title}
            </h1>

            <div className="mt-4 border-t border-slate-100 pt-4">
              <MarkdownLite content={lesson.content} />
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
              <Link
                href={`/subjects/${subject.slug}/quiz?lesson=${lesson.id}`}
                className="btn-primary"
              >
                ✍️ اختبر فهمك في هذا الدرس ({lessonQuestions.length} أسئلة)
              </Link>
              <Link href={`/subjects/${subject.slug}/exam?lesson=${lesson.id}`} className="btn-ghost">
                🧾 امتحان AI على الدرس
              </Link>
            </div>

            <div className="mt-4 flex items-center justify-between text-xs font-semibold">
              {previous ? (
                <Link href={`/subjects/${subject.slug}/lessons/${previous.slug}`} className="text-brand-700 hover:underline">
                  → الدرس السابق: {previous.title}
                </Link>
              ) : (
                <span />
              )}
              {next ? (
                <Link href={`/subjects/${subject.slug}/lessons/${next.slug}`} className="text-brand-700 hover:underline">
                  الدرس التالي: {next.title} ←
                </Link>
              ) : (
                <span />
              )}
            </div>
          </article>

          {subjectBooks.filter((book) => book.status === "ready").length > 0 && (
            <section className="card card-pad">
              <h2 className="font-display text-base font-bold text-slate-900">📎 مصادر مرتبطة بالمادة</h2>
              <p className="mt-1 text-xs text-slate-500">
                المساعد الذكي يستخدم هذه الكتب كسياق إضافي عند الإجابة.
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {subjectBooks
                  .filter((book) => book.status === "ready")
                  .map((book) => (
                    <li key={book.id} className="chip bg-slate-100 text-slate-600">
                      {book.title} · {book.charCount.toLocaleString("ar-EG")} حرفًا
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </div>

        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <LessonAssistant
            lessonId={lesson.id}
            subjectId={subject.id}
            lessonTitle={lesson.title}
          />
        </div>
      </div>
    </div>
  );
}
