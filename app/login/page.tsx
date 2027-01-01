import Link from "next/link";
import { redirect } from "next/navigation";
import LoginForm from "./LoginForm";
import Logo from "@/components/Logo";
import { DEMO_CREDENTIALS, getCurrentUser } from "@/lib/auth";

export const metadata = { title: "تسجيل الدخول | منصة البكالوريا" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "admin" ? "/admin" : "/dashboard");

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-6 sm:px-6">
      <div className="flex items-center justify-between">
        <Logo />
        <Link href="/" className="text-sm font-semibold text-slate-500 hover:text-brand-700">
          رجوع للرئيسية
        </Link>
      </div>

      <div className="flex flex-1 items-center justify-center py-10">
        <div className="w-full max-w-md">
          <div className="card card-pad animate-fade-up">
            <h1 className="font-display text-2xl font-extrabold text-slate-900">تسجيل الدخول</h1>
            <p className="mt-1 text-sm text-slate-500">أكمل من حيث توقفت في مذاكرتك.</p>
            <LoginForm />
          </div>

          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white/70 p-4 text-xs leading-6 text-slate-600">
            <p className="font-bold text-slate-800">حسابات جاهزة للتجربة</p>
            <p>
              طالب: <code className="rounded bg-slate-100 px-1">{DEMO_CREDENTIALS.studentEmail}</code> /{" "}
              <code className="rounded bg-slate-100 px-1">{DEMO_CREDENTIALS.studentPassword}</code>
            </p>
            <p>
              أدمن: البريد المحدد في <code className="rounded bg-slate-100 px-1">ADMIN_EMAIL</code> مع
              كلمة المرور <code className="rounded bg-slate-100 px-1">Admin@1234</code> (يمكن تغييرها
              لاحقًا).
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
