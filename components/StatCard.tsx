import type { ReactNode } from "react";

export default function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "brand",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
  tone?: "brand" | "gold" | "emerald" | "rose" | "slate";
}) {
  const tones: Record<string, string> = {
    brand: "from-brand-50 to-white text-brand-700 ring-brand-100",
    gold: "from-amber-50 to-white text-amber-700 ring-amber-100",
    emerald: "from-emerald-50 to-white text-emerald-700 ring-emerald-100",
    rose: "from-rose-50 to-white text-rose-700 ring-rose-100",
    slate: "from-slate-100 to-white text-slate-700 ring-slate-200",
  };

  return (
    <div className="card card-pad animate-fade-up">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-500">{label}</p>
          <p className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">{value}</p>
          {hint && <p className="mt-1 text-xs font-medium text-slate-400">{hint}</p>}
        </div>
        {icon && (
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xl ring-1 ${tones[tone]}`}
          >
            {icon}
          </span>
        )}
      </div>
    </div>
  );
}
