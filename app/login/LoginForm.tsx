"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await response.json()) as { ok: boolean; error?: string; redirect?: string };
      if (!data.ok) {
        setError(data.error ?? "تعذّر تسجيل الدخول");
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
    <form onSubmit={submit} className="mt-6 space-y-4">
      <div>
        <label className="label" htmlFor="email">
          البريد الإلكتروني
        </label>
        <input
          id="email"
          type="email"
          className="input"
          dir="ltr"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          required
          autoComplete="email"
        />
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
          placeholder="••••••••"
          required
          autoComplete="current-password"
        />
      </div>

      {error && (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p>
      )}

      <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
        {loading ? "جارٍ الدخول…" : "دخول"}
      </button>

      <div className="flex items-center justify-between text-xs">
        <button
          type="button"
          className="font-semibold text-brand-700 hover:underline"
          onClick={() => {
            setEmail("student@bac.test");
            setPassword("Student@123");
          }}
        >
          تعبئة حساب الطالب التجريبي
        </button>
        <a href="/register" className="font-semibold text-slate-500 hover:text-brand-700">
          إنشاء حساب جديد
        </a>
      </div>
    </form>
  );
}
