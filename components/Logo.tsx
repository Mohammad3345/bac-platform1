import Link from "next/link";

export default function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="group flex items-center gap-2.5">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-lg font-black text-white shadow-glow">
        ب
      </span>
      <span className="leading-tight">
        <span className="block font-display text-base font-extrabold text-slate-900">منصة البكالوريا</span>
        {!compact && (
          <span className="block text-[11px] font-medium text-slate-500">الصف الثاني الثانوي — مصر</span>
        )}
      </span>
    </Link>
  );
}
