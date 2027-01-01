import Link from "next/link";
import Logo from "@/components/Logo";
import LogoutButton from "@/components/LogoutButton";
import { requireAdmin } from "@/lib/auth";
import { configuredProviders, getConfig } from "@/lib/config";

const TABS = [
  { href: "/admin", label: "نظرة عامة", emoji: "📊" },
  { href: "/admin/subjects", label: "المواد", emoji: "📚" },
  { href: "/admin/lessons", label: "الدروس", emoji: "🧩" },
  { href: "/admin/questions", label: "الأسئلة", emoji: "❓" },
  { href: "/admin/books", label: "الكتب", emoji: "📎" },
  { href: "/admin/users", label: "المستخدمون", emoji: "👥" },
  { href: "/admin/ai", label: "مزودو AI", emoji: "🛰️" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const configured = configuredProviders();
  const aiEnabled = configured.length > 0;
  const config = getConfig();
  const providerLabel = config.providerOrder
    .map((id) => (configured.some((provider) => provider.id === id) ? id : `${id} (لا مفتاح)`))
    .join(" → ");

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo compact />
            <span className="chip bg-amber-50 text-amber-700">لوحة الأدمن</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-slate-500 sm:block">{admin.email}</span>
            <Link href="/dashboard" className="btn-ghost !px-3 !py-2 text-xs">
              واجهة الطالب
            </Link>
            <LogoutButton className="btn-ghost !px-3 !py-2 text-xs" />
          </div>
        </div>
        <div className="border-t border-slate-100">
          <nav className="no-scrollbar mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-3 py-2 sm:px-6">
            {TABS.map((tab) => (
              <Link
                key={tab.href}
                href={tab.href}
                className="whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-brand-50 hover:text-brand-700 sm:text-sm"
              >
                <span className="me-1">{tab.emoji}</span>
                {tab.label}
              </Link>
            ))}
            <span
              className={`ms-auto hidden whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-bold sm:block ${
                aiEnabled ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
              }`}
            >
              {aiEnabled ? `AI: ${providerLabel}` : "AI احتياطي محلي (لا مفاتيح)"}
            </span>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
