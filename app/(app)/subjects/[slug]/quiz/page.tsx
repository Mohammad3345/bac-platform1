import Link from "next/link";
import { notFound } from "next/navigation";
import QuizRunner from "@/components/QuizRunner";
import { requireUser } from "@/lib/auth";
import { getSubjectBySlug, lessons, questionsForLesson, questionsForSubject } from "@/lib/db";
import { sample, toClientQuestion } from "@/lib/learning";

export const dynamic = "force-dynamic";

export default async function QuizPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lesson?: string }>;
}) {
  const { slug } = await params;
  const { lesson: lessonId } = await searchParams;
  await requireUser();

  const subject = await getSubjectBySlug(slug);
  if (!subject) notFound();

  const lesson = lessonId ? await lessons.byId(lessonId) : null;
  const pool = lesson
    ? await questionsForLesson(lesson.id)
    : await questionsForSubject(subject.id);

  const picked = sample(pool, 5);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <nav className="text-xs text-slate-400">
        <Link href="/subjects" className="hover:text-brand-700">
          المواد
        </Link>
        <span className="mx-1">/</span>
        <Link href={`/subjects/${subject.slug}`} className="hover:text-brand-700">
          {subject.name}
        </Link>
        <span className="mx-1">/</span>
        <span className="text-slate-600">اختبار سريع</span>
      </nav>

      <header className="card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-xl font-extrabold text-slate-900 sm:text-2xl">
              ⚡ اختبار سريع — {lesson ? lesson.title : subject.name}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {picked.length} أسئلة اختيار من متعدد بتصحيح وشرح فوري. كل خطأ يُضاف تلقائيًا إلى دفتر
              الأخطاء.
            </p>
          </div>
          <Link href={`/subjects/${subject.slug}`} className="btn-ghost !py-2 text-xs">
            ← رجوع للمادة
          </Link>
        </div>
      </header>

      {picked.length === 0 ? (
        <div className="card card-pad text-center">
          <p className="text-sm text-slate-600">
            لا توجد أسئلة كافية في هذه المادة بعد. جرّب مادة أخرى أو اطلب من الأدمن إضافة أسئلة.
          </p>
          <Link href="/subjects" className="btn-primary mt-3">
            استعرض المواد
          </Link>
        </div>
      ) : (
        <QuizRunner
          questions={picked.map((question) => toClientQuestion(question))}
          subjectId={subject.id}
          lessonId={lesson?.id ?? null}
          mode={lesson ? "lesson" : "quick"}
        />
      )}
    </div>
  );
}
