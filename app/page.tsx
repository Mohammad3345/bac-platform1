import Link from "next/link";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { DEMO_CREDENTIALS, getCurrentUser, isAdminUser } from "@/lib/auth";
import { platformStats } from "@/lib/db";
import { TRACKS } from "@/lib/tracks";

const FEATURES = [
  {
    emoji: "📚",
    title: "دروس منظّمة حسب المسار",
    body: "كل مادة بها دروس مكتوبة بعناية، ومحتوى الكتب المرفوعة مرتبط بالدروس تلقائيًا.",
  },
  {
    emoji: "🎯",
    title: "اختبارات فورية مع الشرح",
    body: "اختبر سريع في أي مادة، وتصحيح فوري يشرح لك سبب الإجابة الصحيحة.",
  },
  {
    emoji: "📕",
    title: "دفتر أخطاء ومراجعة متباعدة",
    body: "كل سؤال تخطئ فيه يُسجَّل مع المفهوم والشرح، ويعود لك في الوقت المناسب للمراجعة.",
  },
  {
    emoji: "🤖",
    title: "مساعد ذكي لا يعطيك الحل",
    body: "يشرح الخطوات ويسألك سؤالًا وسيطًا بدل إعطاء الإجابة النهائية، ويلخّص الدروس ويولّد امتحانات.",
  },
];

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const [stats, user, query] = await Promise.all([platformStats(), getCurrentUser(), searchParams]);
  const admin = isAdminUser(user);

  // الأدمن المسجّل يُوجَّه تلقائيًا إلى لوحته، إلا لو طلب واجهة الطالب صراحةً (?view=student)
  if (admin && query.view !== "student") redirect("/admin");

  return (
    <>
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        {/* Hero */}
        <section className="pt-10 sm:pt-16">
          <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_.85fr]">
            <div className="animate-fade-up">
              <span className="chip bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                🇪🇬 نظام البكالوريا المصرية — الصف الثاني الثانوي
              </span>
              <h1 className="mt-4 font-display text-3xl font-black leading-[1.25] text-slate-900 sm:text-5xl">
                منصتك الكاملة لمذاكرة
                <span className="bg-gradient-to-l from-brand-600 to-brand-400 bg-clip-text text-transparent">
                  {" "}
                  البكالوريا
                </span>
                <br />
                دروس، تدريب، ودفتر أخطاء يذاكر معك.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-8 text-slate-600">
                ١٢ مادة، دروس مفصّلة، اختبارات سريعة بتصحيح وشرح فوري، ومساعد ذكي يعلّمك طريقة
                التفكير بدل تسليم الحل — كل ما تحتاجه للمذاكرة في مكان واحد.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {user ? (
                  <Link href="/dashboard" className="btn-primary px-6 py-3">
                    اذهب إلى لوحتي
                  </Link>
                ) : (
                  <>
                    <Link href="/register" className="btn-primary px-6 py-3">
                      ابدأ الآن مجانًا
                    </Link>
                    <Link href="/login" className="btn-ghost px-6 py-3">
                      لديّ حساب
                    </Link>
                  </>
                )}
                <Link href="/subjects" className="text-sm font-bold text-brand-700 hover:underline">
                  استعرض المواد ←
                </Link>
              </div>

              <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white/70 p-3 text-xs leading-6 text-slate-600">
                <span className="font-bold text-slate-800">حساب تجريبي:</span>{" "}
                {DEMO_CREDENTIALS.studentEmail} / {DEMO_CREDENTIALS.studentPassword}
                {admin && (
                  <>
                    <span className="mx-1 text-slate-300">|</span>
                    <span className="font-bold text-slate-800">أنت أدمن:</span> لوحة الإدارة على{" "}
                    <Link href="/admin" className="font-bold text-amber-700 hover:underline">
                      /admin
                    </Link>
                  </>
                )}
              </div>
            </div>

            <div className="relative">
              <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-tr from-brand-200/50 via-transparent to-amber-200/40 blur-2xl" />
              <div className="card card-pad animate-fade-up">
                <div className="flex items-center justify-between">
                  <p className="font-display text-lg font-bold text-slate-900">ملخص المنصة</p>
                  <span className="chip bg-emerald-50 text-emerald-700">تعمل الآن</span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {[
                    { label: "مادة دراسية", value: stats.subjects, emoji: "📘" },
                    { label: "درسًا تفاعليًا", value: stats.lessons, emoji: "🧩" },
                    { label: "سؤال MCQ", value: stats.questions, emoji: "❓" },
                    { label: "مسار دراسي", value: TRACKS.length, emoji: "🧭" },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl bg-slate-50 p-3 text-center">
                      <p className="text-xl">{item.emoji}</p>
                      <p className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                        {item.value}
                      </p>
                      <p className="text-xs font-semibold text-slate-500">{item.label}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 rounded-xl bg-brand-600 p-4 text-white">
                  <p className="text-xs opacity-80">المساعد الذكي</p>
                  <p className="mt-1 text-sm font-bold leading-6">
                    «لن أعطيك الإجابة النهائية، لكن سأشرح لك الخطوات وأسألك سؤالًا وسيطًا حتى تصل
                    إليها بنفسك.»
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="mt-16">
          <h2 className="section-title text-center">كل ما تحتاجه في مكان واحد</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="card card-pad transition hover:-translate-y-0.5">
                <span className="text-2xl">{feature.emoji}</span>
                <h3 className="mt-3 font-display text-base font-bold text-slate-900">{feature.title}</h3>
                <p className="mt-2 text-sm leading-7 text-slate-600">{feature.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Tracks */}
        <section className="mt-16">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="section-title">المسارات الأربعة</h2>
            <p className="text-sm text-slate-500">اختر مسارك أثناء التسجيل لتظهر لك موادك التخصصية</p>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TRACKS.map((track) => (
              <div key={track.id} className="card card-pad">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{track.emoji}</span>
                  <h3 className="font-display text-base font-bold text-slate-900">{track.name}</h3>
                </div>
                <p className="mt-2 text-sm leading-7 text-slate-600">{track.description}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {track.subjectNames.map((subject) => (
                    <span key={subject} className="chip bg-slate-100 text-slate-600">
                      {subject}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-center text-sm text-slate-500">
            مواد أساسية للجميع: <strong className="text-slate-700">اللغة العربية</strong> ·{" "}
            <strong className="text-slate-700">اللغة الإنجليزية</strong> ·{" "}
            <strong className="text-slate-700">التاريخ</strong> — ومادة عامة:{" "}
            <strong className="text-slate-700">الثقافة المالية</strong>
          </p>
        </section>

        {/* CTA */}
        <section className="mt-16 overflow-hidden rounded-3xl bg-gradient-to-l from-brand-700 via-brand-600 to-brand-500 p-8 text-white sm:p-12">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-2xl font-extrabold sm:text-3xl">
                جاهز تبدأ مذاكرة منظّمة؟
              </h2>
              <p className="mt-2 text-sm text-brand-50/90">
                سجّل حسابك في دقيقة، واختر مسارك، وستجد دروسك واختباراتك جاهزة.
              </p>
            </div>
            <Link
              href={user ? "/dashboard" : "/register"}
              className="btn bg-white px-6 py-3 text-brand-700 hover:bg-brand-50"
            >
              {user ? "لوحتي" : "إنشاء حساب طالب"}
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white/70">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} منصة البكالوريا — نموذج تعليمي لطلاب الصف الثاني الثانوي.</p>
          <p>
            مبني بـ Next.js · الذكاء الاصطناعي يعمل بكاش ٣٠ يومًا لتقليل التكلفة والزمن.
          </p>
        </div>
      </footer>
    </>
  );
}
