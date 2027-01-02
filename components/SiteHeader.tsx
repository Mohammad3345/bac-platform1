import Link from "next/link";
import Logo from "./Logo";
import LogoutButton from "./LogoutButton";
import { getCurrentUser, isAdminUser } from "@/lib/auth";
import { TRACK_LABELS } from "@/lib/tracks";

const NAV = [
  { href: "/dashboard", label: "لوحتي" },
  { href: "/subjects", label: "المواد" },
  { href: "/mistakes", label: "دفتر الأخطاء" },
];

export default async function SiteHeader() {
  const user = await getCurrentUser();
  // يظهر زر لوحة الأدمن للأدمن فقط، ومخفي تمامًا عن أي طالب
  const admin = isAdminUser(user);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-5">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-brand-50 hover:text-brand-700"
              >
                {item.label}
              </Link>
            ))}
            {admin && (
              <Link
                href="/admin"
                className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-bold text-amber-700 transition hover:bg-amber-100"
              >
                🔐 لوحة الأدمن
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <Link href="/dashboard" className="hidden items-center gap-2 sm:flex">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                  {user.name.trim().charAt(0)}
                </span>
                <span className="leading-tight">
                  <span className="block max-w-[10rem] truncate text-sm font-bold text-slate-800">
                    {user.name}
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    {admin ? "أدمن" : TRACK_LABELS[user.track] ?? "طالب"}
                  </span>
                </span>
              </Link>
              {admin && (
                <Link
                  href="/admin"
                  className="hidden rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-700 transition hover:bg-amber-100 md:inline-block"
                >
                  لوحة الأدمن ↗
                </Link>
              )}
              <LogoutButton className="btn-ghost !px-3 !py-2 text-xs" />
            </>
          ) : (
            <>
              <Link href="/login" className="btn-ghost !px-3 !py-2 text-xs sm:text-sm">
                دخول
              </Link>
              <Link href="/register" className="btn-primary !px-3 !py-2 text-xs sm:text-sm">
                حساب جديد
              </Link>
            </>
          )}
        </div>
      </div>

      {user && (
        <div className="border-t border-slate-100 md:hidden">
          <div className="no-scrollbar mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-3 py-2">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-brand-50 hover:text-brand-700"
              >
                {item.label}
              </Link>
            ))}
            {admin && (
              <Link
                href="/admin"
                className="whitespace-nowrap rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700"
              >
                🔐 لوحة الأدمن
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
