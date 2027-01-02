import SubmitButton from "@/components/SubmitButton";
import { createLessonAction, deleteLessonAction, updateLessonAction } from "../actions";
import { lessons, questions, subjects } from "@/lib/db";
import { formatDate } from "@/lib/utils";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminLessonsPage() {
  // حماية من قاعدة البيانات قبل أي قراءة بيانات
  await requireAdmin();
  const [allSubjects, allLessons, allQuestions] = await Promise.all([
    subjects.all(),
    lessons.all(),
    questions.all(),
  ]);
  const sortedSubjects = [...allSubjects].sort((a, b) => a.order - b.order);
  const subjectName = new Map(allSubjects.map((subject) => [subject.id, subject.name]));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">إدارة الدروس</h1>
        <p className="mt-1 text-sm text-slate-500">
          {allLessons.length} درسًا — أي تعديل في محتوى الدرس يمسح كاش المادة تلقائيًا (لأن المحتوى سياق
          إجابة المساعد).
        </p>
      </header>

      <section className="card card-pad">
        <h2 className="section-title">➕ درس جديد</h2>
        <form action={createLessonAction} className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">المادة *</label>
            <select name="subjectId" className="input" required>
              <option value="">اختر المادة</option>
              {sortedSubjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">عنوان الدرس *</label>
            <input name="title" className="input" required placeholder="مثال: البلاغة — الاستعارة" />
          </div>
          <div>
            <label className="label">الرابط (slug) — اختياري</label>
            <input name="slug" className="input" dir="ltr" placeholder="balagha-istiara" />
          </div>
          <div>
            <label className="label">الترتيب</label>
            <input name="order" type="number" className="input" defaultValue={1} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">
              المحتوى * <span className="font-normal text-slate-400">(يدعم ## عناوين، - نقاط، &gt; تنبيه، **تأكيد**، ``` كود)</span>
            </label>
            <textarea
              name="content"
              className="input min-h-40 font-mono text-xs leading-6"
              required
              placeholder="## عنوان&#10;- نقطة أولى&#10;- نقطة ثانية&#10;&gt; تنبيه مهم"
            />
          </div>
          <div className="sm:col-span-2">
            <SubmitButton>حفظ الدرس</SubmitButton>
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <h2 className="section-title">الدروس الحالية</h2>
        {sortedSubjects.map((subject) => {
          const subjectLessons = allLessons
            .filter((lesson) => lesson.subjectId === subject.id)
            .sort((a, b) => a.order - b.order);
          if (subjectLessons.length === 0) return null;

          return (
            <div key={subject.id} className="card card-pad">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900">
                  {subject.emoji} {subject.name}
                </h3>
                <span className="chip bg-slate-100 text-slate-600">{subjectLessons.length} درس</span>
              </div>

              <div className="mt-3 space-y-2">
                {subjectLessons.map((lesson) => {
                  const questionCount = allQuestions.filter(
                    (question) => question.lessonId === lesson.id,
                  ).length;
                  return (
                    <details
                      key={lesson.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/40 p-3"
                    >
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-bold text-slate-800">
                          {lesson.order}. {lesson.title}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {questionCount} سؤال · آخر تحديث {formatDate(lesson.updatedAt)}
                        </span>
                      </summary>

                      <form action={updateLessonAction} className="mt-3 grid gap-3 sm:grid-cols-2">
                        <input type="hidden" name="id" value={lesson.id} />
                        <div>
                          <label className="label">المادة</label>
                          <select name="subjectId" className="input" defaultValue={lesson.subjectId}>
                            {sortedSubjects.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="label">العنوان</label>
                          <input name="title" className="input" defaultValue={lesson.title} />
                        </div>
                        <div>
                          <label className="label">الرابط</label>
                          <input name="slug" className="input" dir="ltr" defaultValue={lesson.slug} />
                        </div>
                        <div>
                          <label className="label">الترتيب</label>
                          <input name="order" type="number" className="input" defaultValue={lesson.order} />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="label">المحتوى</label>
                          <textarea
                            name="content"
                            className="input min-h-48 font-mono text-xs leading-6"
                            defaultValue={lesson.content}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <SubmitButton className="btn-primary !py-2 text-xs">حفظ التعديلات</SubmitButton>
                        </div>
                      </form>

                      <form action={deleteLessonAction} className="mt-2">
                        <input type="hidden" name="id" value={lesson.id} />
                        <SubmitButton
                          className="btn-danger !py-2 text-xs"
                          confirmText={`حذف الدرس «${lesson.title}» وأسئلته؟`}
                        >
                          حذف الدرس
                        </SubmitButton>
                      </form>
                    </details>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      <p className="text-xs text-slate-400">
        المادة الحالية لكل درس: {subjectName.size} مادة متاحة في القائمة المنسدلة أعلاه.
      </p>
    </div>
  );
}
