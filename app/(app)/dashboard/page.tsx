import Link from "next/link";
import StatCard from "@/components/StatCard";
import { isAdminUser, requireUser } from "@/lib/auth";
import {
  attemptsForUser,
  books,
  lessons,
  mistakesForUser,
  questions,
  subjects,
  subjectsForTrack,
} from "@/lib/db";
import { isDueToday, studentStats } from "@/lib/learning";
import { trackInfo } from "@/lib/tracks";

export const metadata = { title: "لوحتي | منصة البكالوريا" };
export const dynamic = "force-dynamic";

const MODE_LABEL: Record<string, string> = {
  quick: "اختبار سريع",
  "ai-exam": "امتحان AI",
  lesson: "تدريب درس",
};

export default async function DashboardPage() {
  const user = await requireUser();
  const [stats, subjectList, allSubjects, allLessons, allQuestions, allBooks, userMistakes, userAttempts] =
    await Promise.all([
      studentStats(user.id),
      subjectsForTrack(user.track),
      subjects.all(),
      lessons.all(),
      questions.all(),
      books.all(),
      mistakesForUser(user.id),
      attemptsForUser(user.id),
    ]);

  const track = trackInfo(user.track);
  const dueMistakes = userMistakes.filter(
    (mistake) => !mistake.mastered && isDueToday(mistake.nextReviewAt),
  );
  const subjectName = new Map(allSubjects.map((subject) => [subject.id, subject.name]));

  const lessonCount = new Map<string, number>();
  for (const lesson of allLessons) {
    lessonCount.set(lesson.subjectId, (lessonCount.get(lesson.subjectId) ?? 0) + 1);
  }
  const questionCount = new Map<string, number>();
  for (const question of allQuestions) {
    questionCount.set(question.subjectId, (questionCount.get(question.subjectId) ?? 0) + 1);
  }
  const bookCount = new Map<string, number>();
  for (const book of allBooks) {
    bookCount.set(book.subjectId, (bookCount.get(book.subjectId) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <section className="card card-pad flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-semibold text-slate-500">أهلًا بك من جديد 👋</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            {user.name}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="chip bg-brand-50 text-brand-700">
              {track ? `${track.emoji} مسار ${track.name}` : "مسار غير محدد"}
            </span>
            <span className="chip bg-slate-100 text-slate-600">{subjectList.length} مادة متاحة لك</span>
            {isAdminUser(user) && (
              <Link href="/admin" className="chip bg-amber-50 text-amber-700 hover:bg-amber-100">
                لوحة الأدمن ←
              </Link>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/subjects" className="btn-primary">
            ابدأ مذاكرة
          </Link>
          <Link href="/mistakes" className="btn-ghost">
            مراجعة الأخطاء
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="عدد المحاولات" value={stats.attempts} icon="🧪" hint="اختبارات وامتحانات مكتملة" />
        <StatCard
          label="متوسط الدرجات"
          value={`${stats.averageScore}%`}
          icon="📈"
          tone="emerald"
          hint={`${stats.totalCorrect} إجابة صحيحة من ${stats.totalQuestionsAnswered}`}
        />
        <StatCard label="عدد الأخطاء" value={stats.mistakes} icon="📕" tone="rose" hint="أسئلة تحتاج مراجعة" />
        <StatCard
          label="مراجعات اليوم"
          value={stats.dueReviews}
          icon="⏰"
          tone="gold"
          hint={`${stats.masteredMistakes} خطأ تم إتقانه`}
        />
      </section>

      <section className="card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">مراجعات اليوم</h2>
          <Link href="/mistakes" className="text-sm font-bold text-brand-700 hover:underline">
            كل دفتر الأخطاء ←
          </Link>
        </div>

        {dueMistakes.length === 0 ? (
          <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
            لا توجد مراجعات مستحقة اليوم. أحسنت! يمكنك حل اختبار سريع لتظهر مفاهيم جديدة.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {dueMistakes.slice(0, 4).map((mistake) => (
              <li
                key={mistake.id}
                className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-bold text-slate-800">{mistake.prompt}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    المفهوم: {mistake.concept} · أخطأت {mistake.wrongCount} مرة
                  </p>
                </div>
                <Link href={`/mistakes#${mistake.id}`} className="btn-soft shrink-0 !py-1.5 text-xs">
                  راجع الآن
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.25fr_.75fr]">
        <div className="card card-pad">
          <div className="flex items-center justify-between">
            <h2 className="section-title">آخر المحاولات</h2>
            <span className="text-xs text-slate-400">أحدث {Math.min(5, userAttempts.length)} محاولة</span>
          </div>
          {userAttempts.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              لم تحلّ أي اختبار بعد. ابدأ باختبار سريع من أي مادة لتظهر نتائجك هنا.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] text-start text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs text-slate-500">
                    <th className="py-2 text-start font-semibold">التاريخ</th>
                    <th className="py-2 text-start font-semibold">المادة</th>
                    <th className="py-2 text-start font-semibold">النتيجة</th>
                    <th className="py-2 text-start font-semibold">النوع</th>
                  </tr>
                </thead>
                <tbody>
                  {userAttempts.slice(0, 5).map((attempt) => {
                    const percent = attempt.total ? Math.round((attempt.score / attempt.total) * 100) : 0;
                    return (
                      <tr key={attempt.id} className="border-b border-slate-50 last:border-0">
                        <td className="py-2.5 text-xs text-slate-500">
                          {new Date(attempt.createdAt).toLocaleDateString("ar-EG", {
                            day: "numeric",
                            month: "short",
                          })}
                        </td>
                        <td className="py-2.5 font-semibold text-slate-700">
                          {subjectName.get(attempt.subjectId) ?? "مادة"}
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`chip ${
                              percent >= 70
                                ? "bg-emerald-50 text-emerald-700"
                                : percent >= 40
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {attempt.score}/{attempt.total} · {percent}%
                          </span>
                        </td>
                        <td className="py-2.5 text-xs text-slate-500">
                          {MODE_LABEL[attempt.mode] ?? attempt.mode}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card card-pad">
          <h2 className="section-title">موادك</h2>
          <ul className="mt-3 space-y-2">
            {subjectList.slice(0, 6).map((subject) => (
              <li key={subject.id}>
                <Link
                  href={`/subjects/${subject.slug}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2.5 transition hover:border-brand-200 hover:bg-brand-50/40"
                >
                  <span className="flex items-center gap-2">
                    <span className="text-lg">{subject.emoji}</span>
                    <span className="text-sm font-bold text-slate-800">{subject.name}</span>
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {lessonCount.get(subject.id) ?? 0} درس · {questionCount.get(subject.id) ?? 0} سؤال
                    {(bookCount.get(subject.id) ?? 0) > 0 ? ` · ${bookCount.get(subject.id)} كتاب` : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/subjects"
            className="mt-3 block text-center text-sm font-bold text-brand-700 hover:underline"
          >
            كل المواد ({subjectList.length}) ←
          </Link>
        </div>
      </section>
    </div>
  );
}
