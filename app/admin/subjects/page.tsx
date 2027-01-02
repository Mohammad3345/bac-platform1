import SubmitButton from "@/components/SubmitButton";
import { createSubjectAction, deleteSubjectAction, updateSubjectAction } from "../actions";
import { lessons, questions, subjects } from "@/lib/db";
import { TRACKS } from "@/lib/tracks";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const CATEGORY_OPTIONS = [
  { value: "core", label: "أساسية (للجميع)" },
  { value: "track", label: "تخصصية (حسب المسار)" },
  { value: "general", label: "عامة" },
];

function TrackChecks({ selected }: { selected: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {TRACKS.map((track) => (
        <label
          key={track.id}
          className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 has-[:checked]:border-brand-400 has-[:checked]:bg-brand-50 has-[:checked]:text-brand-700"
        >
          <input
            type="checkbox"
            name="tracks"
            value={track.id}
            defaultChecked={selected.includes(track.id)}
            className="h-3.5 w-3.5 accent-brand-600"
          />
          {track.name}
        </label>
      ))}
    </div>
  );
}

export default async function AdminSubjectsPage() {
  // حماية من قاعدة البيانات قبل أي قراءة بيانات
  await requireAdmin();
  const [allSubjects, allLessons, allQuestions] = await Promise.all([
    subjects.all(),
    lessons.all(),
    questions.all(),
  ]);
  const sorted = [...allSubjects].sort((a, b) => a.order - b.order);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">إدارة المواد</h1>
        <p className="mt-1 text-sm text-slate-500">
          {sorted.length} مادة — أضف مادة جديدة، عدّل خصائصها أو احذفها مع دروسها وأسئلتها.
        </p>
      </header>

      <section className="card card-pad">
        <h2 className="section-title">➕ مادة جديدة</h2>
        <form action={createSubjectAction} className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">اسم المادة *</label>
            <input name="name" className="input" required placeholder="مثال: الجغرافيا" />
          </div>
          <div>
            <label className="label">الرابط (slug) — اختياري</label>
            <input name="slug" className="input" dir="ltr" placeholder="geography" />
          </div>
          <div>
            <label className="label">التصنيف *</label>
            <select name="category" className="input" defaultValue="track">
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">ترتيب العرض</label>
            <input name="order" type="number" className="input" defaultValue={sorted.length + 1} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">الوصف</label>
            <textarea name="description" className="input min-h-20" placeholder="وصف قصير للمادة" />
          </div>
          <div>
            <label className="label">إيموجي</label>
            <input name="emoji" className="input" defaultValue="📘" maxLength={4} />
          </div>
          <div>
            <label className="label">اللون</label>
            <input name="color" type="color" className="input h-11" defaultValue="#1d6ff0" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">المسارات (اتركها فارغة = متاحة للجميع)</label>
            <TrackChecks selected={[]} />
          </div>
          <div className="sm:col-span-2">
            <SubmitButton>حفظ المادة</SubmitButton>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">المواد الحالية</h2>
        {sorted.map((subject) => {
          const lessonCount = allLessons.filter((lesson) => lesson.subjectId === subject.id).length;
          const questionCount = allQuestions.filter((question) => question.subjectId === subject.id).length;
          return (
            <div key={subject.id} className="card card-pad">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-xl"
                    style={{ backgroundColor: `${subject.color}18`, color: subject.color }}
                  >
                    {subject.emoji}
                  </span>
                  <div>
                    <p className="font-bold text-slate-900">{subject.name}</p>
                    <p className="text-[11px] text-slate-500" dir="ltr">
                      /{subject.slug}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="chip bg-slate-100 text-slate-600">
                    {subject.category === "core" ? "أساسية" : subject.category === "general" ? "عامة" : "تخصصية"}
                  </span>
                  <span className="chip bg-brand-50 text-brand-700">{lessonCount} درس</span>
                  <span className="chip bg-amber-50 text-amber-700">{questionCount} سؤال</span>
                </div>
              </div>

              <details className="mt-3 rounded-xl border border-slate-200 bg-slate-50/40 p-3">
                <summary className="cursor-pointer text-xs font-bold text-brand-700">
                  تعديل بيانات المادة
                </summary>
                <form action={updateSubjectAction} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="id" value={subject.id} />
                  <div>
                    <label className="label">الاسم</label>
                    <input name="name" className="input" defaultValue={subject.name} />
                  </div>
                  <div>
                    <label className="label">الرابط (slug)</label>
                    <input name="slug" className="input" dir="ltr" defaultValue={subject.slug} />
                  </div>
                  <div>
                    <label className="label">التصنيف</label>
                    <select name="category" className="input" defaultValue={subject.category}>
                      {CATEGORY_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">الترتيب</label>
                    <input name="order" type="number" className="input" defaultValue={subject.order} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">الوصف</label>
                    <textarea name="description" className="input min-h-16" defaultValue={subject.description} />
                  </div>
                  <div>
                    <label className="label">إيموجي</label>
                    <input name="emoji" className="input" defaultValue={subject.emoji} maxLength={4} />
                  </div>
                  <div>
                    <label className="label">اللون</label>
                    <input name="color" type="color" className="input h-11" defaultValue={subject.color} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">المسارات</label>
                    <TrackChecks selected={subject.tracks} />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap gap-2">
                    <SubmitButton className="btn-primary !py-2 text-xs">حفظ التعديلات</SubmitButton>
                  </div>
                </form>
                <form action={deleteSubjectAction} className="mt-2">
                  <input type="hidden" name="id" value={subject.id} />
                  <SubmitButton
                    className="btn-danger !py-2 text-xs"
                    confirmText={`حذف المادة «${subject.name}» مع كل دروسها وأسئلتها وكتبها؟`}
                  >
                    حذف المادة نهائيًا
                  </SubmitButton>
                </form>
              </details>
            </div>
          );
        })}
      </section>
    </div>
  );
}
