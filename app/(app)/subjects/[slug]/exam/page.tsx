import Link from "next/link";
import { notFound } from "next/navigation";
import AiExamPanel from "@/components/AiExamPanel";
import { requireUser } from "@/lib/auth";
import { getSubjectBySlug, lessons, lessonsForSubject } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function ExamPage({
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
  const subjectLessons = await lessonsForSubject(subject.id);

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
        <span className="text-slate-600">امتحان AI</span>
      </nav>

      <AiExamPanel
        subjectId={subject.id}
        lessonId={lesson?.id ?? null}
        subjectName={lesson ? `${subject.name} — ${lesson.title}` : subject.name}
      />

      <div className="card card-pad">
        <h2 className="font-display text-base font-bold text-slate-900">توليد امتحان على درس محدد</h2>
        <p className="mt-1 text-xs text-slate-500">
          اختر درسًا لتوليد الامتحان من محتواه فقط بدل المادة كلها.
        </p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {subjectLessons.map((item) => (
            <li key={item.id}>
              <Link
                href={`/subjects/${subject.slug}/exam?lesson=${item.id}`}
                className={`chip transition ${
                  lesson?.id === item.id
                    ? "bg-brand-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-brand-50 hover:text-brand-700"
                }`}
              >
                {item.title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
