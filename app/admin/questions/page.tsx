import SubmitButton from "@/components/SubmitButton";
import { createQuestionAction, deleteQuestionAction, updateQuestionAction } from "../actions";
import { lessons, questions, subjects } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const DIFFICULTY_LABEL: Record<string, string> = {
  easy: "سهل",
  medium: "متوسط",
  hard: "صعب",
};

export default async function AdminQuestionsPage() {
  // حماية من قاعدة البيانات قبل أي قراءة بيانات
  await requireAdmin();
  const [allSubjects, allLessons, allQuestions] = await Promise.all([
    subjects.all(),
    lessons.all(),
    questions.all(),
  ]);
  const sortedSubjects = [...allSubjects].sort((a, b) => a.order - b.order);
  const subjectName = new Map(allSubjects.map((subject) => [subject.id, subject.name]));
  const lessonTitle = new Map(allLessons.map((lesson) => [lesson.id, lesson.title]));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">بنك الأسئلة</h1>
        <p className="mt-1 text-sm text-slate-500">
          {allQuestions.length} سؤالًا — كل سؤال يحتاج شرحًا واضحًا لأنه يظهر للطالب بعد التصحيح ويُخزَّن
          في دفتر أخطائه.
        </p>
      </header>

      <section className="card card-pad">
        <h2 className="section-title">➕ سؤال جديد</h2>
        <form action={createQuestionAction} className="mt-3 grid gap-3 sm:grid-cols-2">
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
            <label className="label">الدرس (اختياري)</label>
            <select name="lessonId" className="input">
              <option value="">بدون درس محدد</option>
              {allLessons.map((lesson) => (
                <option key={lesson.id} value={lesson.id}>
                  {subjectName.get(lesson.subjectId)} — {lesson.title}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">نص السؤال *</label>
            <textarea name="prompt" className="input min-h-16" required placeholder="اكتب نص السؤال" />
          </div>
          <div>
            <label className="label">الخيار أ</label>
            <input name="option1" className="input" />
          </div>
          <div>
            <label className="label">الخيار ب</label>
            <input name="option2" className="input" />
          </div>
          <div>
            <label className="label">الخيار ج</label>
            <input name="option3" className="input" />
          </div>
          <div>
            <label className="label">الخيار د</label>
            <input name="option4" className="input" />
          </div>
          <div>
            <label className="label">الإجابة الصحيحة</label>
            <select name="correctIndex" className="input" defaultValue="0">
              <option value="0">الخيار أ</option>
              <option value="1">الخيار ب</option>
              <option value="2">الخيار ج</option>
              <option value="3">الخيار د</option>
            </select>
          </div>
          <div>
            <label className="label">نوع السؤال</label>
            <select name="type" className="input" defaultValue="mcq">
              <option value="mcq">اختيار من متعدد</option>
              <option value="essay">مقالي</option>
            </select>
          </div>
          <div>
            <label className="label">المفهوم (يظهر في دفتر الأخطاء)</label>
            <input name="concept" className="input" placeholder="مثال: أركان التشبيه" />
          </div>
          <div>
            <label className="label">الصعوبة</label>
            <select name="difficulty" className="input" defaultValue="medium">
              <option value="easy">سهل</option>
              <option value="medium">متوسط</option>
              <option value="hard">صعب</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">الشرح *</label>
            <textarea name="explanation" className="input min-h-20" placeholder="لماذا هذه الإجابة صحيحة؟" />
          </div>
          <div className="sm:col-span-2">
            <SubmitButton>حفظ السؤال</SubmitButton>
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <h2 className="section-title">الأسئلة الحالية</h2>
        {sortedSubjects.map((subject) => {
          const subjectQuestions = allQuestions.filter((question) => question.subjectId === subject.id);
          if (subjectQuestions.length === 0) return null;

          return (
            <div key={subject.id} className="card card-pad">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900">
                  {subject.emoji} {subject.name}
                </h3>
                <span className="chip bg-slate-100 text-slate-600">{subjectQuestions.length} سؤال</span>
              </div>

              <div className="mt-3 space-y-2">
                {subjectQuestions.map((question) => (
                  <details
                    key={question.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/40 p-3"
                  >
                    <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                      <span className="line-clamp-2">{question.prompt}</span>
                      <span className="mt-1 flex flex-wrap gap-1.5 text-[10px]">
                        <span className="chip bg-brand-50 text-brand-700">
                          {question.type === "mcq" ? "اختيار من متعدد" : "مقالي"}
                        </span>
                        <span className="chip bg-slate-100 text-slate-600">
                          {DIFFICULTY_LABEL[question.difficulty]}
                        </span>
                        {question.lessonId && (
                          <span className="chip bg-amber-50 text-amber-700">
                            {lessonTitle.get(question.lessonId)}
                          </span>
                        )}
                      </span>
                    </summary>

                    <form action={updateQuestionAction} className="mt-3 grid gap-3 sm:grid-cols-2">
                      <input type="hidden" name="id" value={question.id} />
                      <div>
                        <label className="label">المادة</label>
                        <select name="subjectId" className="input" defaultValue={question.subjectId}>
                          {sortedSubjects.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="label">الدرس</label>
                        <select name="lessonId" className="input" defaultValue={question.lessonId ?? ""}>
                          <option value="">بدون درس محدد</option>
                          {allLessons.map((lesson) => (
                            <option key={lesson.id} value={lesson.id}>
                              {lesson.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="label">نص السؤال</label>
                        <textarea name="prompt" className="input min-h-16" defaultValue={question.prompt} />
                      </div>
                      {[0, 1, 2, 3].map((index) => (
                        <div key={index}>
                          <label className="label">الخيار {["أ", "ب", "ج", "د"][index]}</label>
                          <input
                            name={`option${index + 1}`}
                            className="input"
                            defaultValue={question.options[index] ?? ""}
                          />
                        </div>
                      ))}
                      <div>
                        <label className="label">الإجابة الصحيحة</label>
                        <select
                          name="correctIndex"
                          className="input"
                          defaultValue={String(question.correctIndex ?? 0)}
                        >
                          <option value="0">الخيار أ</option>
                          <option value="1">الخيار ب</option>
                          <option value="2">الخيار ج</option>
                          <option value="3">الخيار د</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">المفهوم</label>
                        <input name="concept" className="input" defaultValue={question.concept} />
                      </div>
                      <div>
                        <label className="label">الصعوبة</label>
                        <select name="difficulty" className="input" defaultValue={question.difficulty}>
                          <option value="easy">سهل</option>
                          <option value="medium">متوسط</option>
                          <option value="hard">صعب</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="label">الشرح</label>
                        <textarea
                          name="explanation"
                          className="input min-h-20"
                          defaultValue={question.explanation}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <SubmitButton className="btn-primary !py-2 text-xs">حفظ التعديلات</SubmitButton>
                      </div>
                    </form>

                    <form action={deleteQuestionAction} className="mt-2">
                      <input type="hidden" name="id" value={question.id} />
                      <SubmitButton
                        className="btn-danger !py-2 text-xs"
                        confirmText="حذف هذا السؤال من البنك (وسيُحذف من دفاتر أخطاء الطلاب)؟"
                      >
                        حذف السؤال
                      </SubmitButton>
                    </form>
                  </details>
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
