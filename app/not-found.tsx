import Link from "next/link";
import Logo from "@/components/Logo";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-4 text-center">
      <Logo />
      <p className="mt-8 font-display text-6xl font-black text-brand-600">٤٠٤</p>
      <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900">
        الصفحة التي تبحث عنها غير موجودة
      </h1>
      <p className="mt-2 max-w-md text-sm leading-7 text-slate-500">
        قد يكون الرابط قديمًا أو أن المادة/الدرس تم حذفه من لوحة الأدمن.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/dashboard" className="btn-primary">
          لوحتي
        </Link>
        <Link href="/subjects" className="btn-ghost">
          كل المواد
        </Link>
        <Link href="/" className="btn-soft">
          الصفحة الرئيسية
        </Link>
      </div>
    </main>
  );
}
