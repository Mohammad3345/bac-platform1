"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { TRACKS } from "@/lib/tracks";

export default function RegisterForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [track, setTrack] = useState<string>("medicine");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, track }),
      });
      const data = (await response.json()) as { ok: boolean; error?: string; redirect?: string };
      if (!data.ok) {
        setError(data.error ?? "تعذّر إنشاء الحساب");
        return;
      }
      router.replace(data.redirect ?? "/dashboard");
      router.refresh();
    } catch {
      setError("تعذّر الاتصال بالخادم، حاول مرة أخرى");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="name">
            الاسم الكامل
          </label>
          <input
            id="name"
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="مثال: أحمد محمد"
            required
            minLength={3}
            autoComplete="name"
          />
        </div>
        <div>
          <label className="label" htmlFor="email">
            البريد الإلكتروني
          </label>
          <input
            id="email"
            type="email"
            dir="ltr"
            className="input"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            autoComplete="email"
          />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="password">
          كلمة المرور
        </label>
        <input
          id="password"
          type="password"
          className="input"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="٦ أحرف على الأقل"
          required
          minLength={6}
          autoComplete="new-password"
        />
      </div>

      <div>
        <span className="label">المسار الدراسي</span>
        <div className="grid gap-3 sm:grid-cols-2">
          {TRACKS.map((item) => {
            const active = track === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTrack(item.id)}
                className={`rounded-xl border p-3 text-start transition ${
                  active
                    ? "border-brand-500 bg-brand-50 ring-2 ring-brand-200"
                    : "border-slate-200 bg-white hover:border-brand-200"
                }`}
                aria-pressed={active}
              >
                <span className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="text-lg">{item.emoji}</span>
                  {item.name}
                </span>
                <span className="mt-1 block text-xs leading-6 text-slate-500">{item.description}</span>
                <span className="mt-1 block text-[11px] font-semibold text-brand-700">
                  {item.subjectNames.join(" · ")}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p>
      )}

      <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
        {loading ? "جارٍ إنشاء الحساب…" : "إنشاء الحساب"}
      </button>

      <p className="text-center text-xs text-slate-500">
        لديك حساب بالفعل؟{" "}
        <a href="/login" className="font-semibold text-brand-700 hover:underline">
          تسجيل الدخول
        </a>
      </p>
    </form>
  );
}
