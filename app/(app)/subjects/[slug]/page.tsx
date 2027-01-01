import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import {
  booksForSubject,
  getSubjectBySlug,
  lessonsForSubject,
  questionsForSubject,
} from "@/lib/db";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, { text: string; className: string }> = {
  ready: { text: "تمت المعالجة", className: "bg-emerald-50 text-emerald-700" },
  processing: { text: "قيد المعالجة", className: "bg-amber-50 text-amber-700" },
  failed: { text: "فشل الاستخراج", className: "bg-rose-50 text-rose-700" },
};

export default async function SubjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await requireUser();

  const subject = await getSubjectBySlug(slug);
  if (!subject) notFound();

  const [subjectLessons, subjectQuestions, subjectBooks] = await Promise.all([
    lessonsForSubject(subject.id),
    questionsForSubject(subject.id),
    booksForSubject(subject.id),
  ]);

  return (
    <div className="space-y-6">
      <nav className="text-xs text-slate-400">
        <Link href="/subjects" className="hover:text-brand-700">
          المواد
        </Link>
        <span className="mx-1">/</span>
        <span className="text-slate-600">{subject.name}</span>
      </nav>

      <header className="card card-pad flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            className="flex h-14 w-14 items-center justify-center rounded-2xl text-3xl"
            style={{ backgroundColor: `${subject.color}18`, color: subject.color }}
          >
            {subject.emoji}
          </span>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900">{subject.name}</h1>
            <p className="mt-1 max-w-xl text-sm leading-7 text-slate-600">{subject.description}</p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
              <span className="chip bg-brand-50 text-brand-700">{subjectLessons.length} درس</span>
              <span className="chip bg-slate-100 text-slate-600">{subjectQuestions.length} سؤال</span>
              <span className="chip bg-amber-50 text-amber-700">{subjectBooks.length} كتاب</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 sm:flex-col">
          <Link href={`/subjects/${subject.slug}/quiz`} className="btn-primary">
            ⚡ اختبار سريع
          </Link>
          <Link href={`/subjects/${subject.slug}/exam`} className="btn-ghost">
            🧾 امتحان AI
          </Link>
        </div>
      </header>

      <section className="card card-pad">
        <h2 className="section-title">الدروس</h2>
        {subjectLessons.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">لا توجد دروس منشورة لهذه المادة بعد.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {subjectLessons.map((lesson, index) => {
              const lessonQuestions = subjectQuestions.filter(
                (question) => question.lessonId === lesson.id,
              ).length;
              return (
                <li key={lesson.id}>
                  <Link
                    href={`/subjects/${subject.slug}/lessons/${lesson.slug}`}
                    className="flex flex-col gap-1 rounded-xl border border-slate-200/80 p-3.5 transition hover:border-brand-200 hover:bg-brand-50/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-xs font-bold text-brand-700">
                        {index + 1}
                      </span>
                      <div>
                        <p className="font-bold text-slate-800">{lesson.title}</p>
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                          {lesson.content.replace(/[#*>`]/g, "").slice(0, 110)}…
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold text-slate-400">
                      {lessonQuestions} سؤال · اقرأ الدرس ←
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">كتب المادة</h2>
          <span className="text-xs text-slate-400">
            الكتب المرفوعة تُستخدم كسياق للمساعد الذكي وأسئلة الامتحان
          </span>
        </div>
        {subjectBooks.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            لم تُرفع كتب لهذه المادة بعد. يمكن للأدمن رفع PDF / DOCX / TXT من لوحة الأدمن.
          </p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {subjectBooks.map((book) => {
              const status = STATUS_LABEL[book.status] ?? STATUS_LABEL.processing;
              return (
                <li key={book.id} className="rounded-xl border border-slate-200/80 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-slate-800">{book.title}</p>
                    <span className={`chip ${status.className}`}>{status.text}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500" dir="ltr">
                    {book.fileName} · {(book.size / 1024).toFixed(0)} KB
                  </p>
                  {book.status === "ready" ? (
                    <p className="mt-1 text-[11px] text-slate-400">
                      {book.charCount.toLocaleString("ar-EG")} حرفًا مستخرجًا
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-rose-500">{book.error}</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
