import Link from "next/link";
import { redirect } from "next/navigation";
import RegisterForm from "./RegisterForm";
import Logo from "@/components/Logo";
import { getCurrentUser, isAdminUser } from "@/lib/auth";

export const metadata = { title: "إنشاء حساب | منصة البكالوريا" };

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect(isAdminUser(user) ? "/admin" : "/dashboard");

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-6 sm:px-6">
      <div className="flex items-center justify-between">
        <Logo />
        <Link href="/" className="text-sm font-semibold text-slate-500 hover:text-brand-700">
          رجوع للرئيسية
        </Link>
      </div>

      <div className="flex flex-1 items-center justify-center py-10">
        <div className="w-full max-w-2xl">
          <div className="card card-pad animate-fade-up">
            <h1 className="font-display text-2xl font-extrabold text-slate-900">إنشاء حساب طالب</h1>
            <p className="mt-1 text-sm text-slate-500">
              اختر مسارك الدراسي لتظهر لك موادك التخصصية إلى جانب المواد الأساسية.
            </p>
            <RegisterForm />
          </div>
        </div>
      </div>
    </main>
  );
}
