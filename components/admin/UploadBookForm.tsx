"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export default function UploadBookForm({
  subjects,
}: {
  subjects: { id: string; name: string; emoji: string }[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement | null>(null);
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!file || !subjectId) {
      setMessage({ kind: "error", text: "اختر المادة والملف أولًا" });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("subjectId", subjectId);
      body.append("title", title);

      const response = await fetch("/api/admin/books", { method: "POST", body });
      const data = (await response.json()) as {
        ok: boolean;
        error?: string;
        book?: { title: string; status: string; charCount: number; error?: string };
      };

      if (!data.ok || !data.book) {
        setMessage({ kind: "error", text: data.error ?? "تعذّر رفع الملف" });
        return;
      }

      if (data.book.status === "ready") {
        setMessage({
          kind: "ok",
          text: `تم استخراج ${data.book.charCount.toLocaleString("ar-EG")} حرفًا من «${data.book.title}» وربطها بالمادة.`,
        });
      } else {
        setMessage({
          kind: "error",
          text: data.book.error ?? "تم الرفع لكن لم يُستخرج نص من الملف.",
        });
      }

      setFile(null);
      setTitle("");
      formRef.current?.reset();
      router.refresh();
    } catch {
      setMessage({ kind: "error", text: "تعذّر الاتصال بالخادم" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-2">
      <div>
        <label className="label">المادة *</label>
        <select
          className="input"
          value={subjectId}
          onChange={(event) => setSubjectId(event.target.value)}
          required
        >
          {subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.emoji} {subject.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">عنوان الكتاب (اختياري)</label>
        <input
          className="input"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="يُستخدم اسم الملف إن تُرك فارغًا"
        />
      </div>
      <div className="sm:col-span-2">
        <label className="label">الملف (PDF / DOCX / TXT) — حتى ١٢ ميجابايت *</label>
        <input
          type="file"
          accept=".pdf,.docx,.doc,.txt,.md,.csv,application/pdf,text/plain"
          className="input file:me-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-brand-700"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          required
        />
      </div>

      <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "جارٍ الرفع والاستخراج…" : "رفع ومعالجة الكتاب"}
        </button>
        <span className="text-[11px] text-slate-400">
          يستخدم Mammoth لملفات Word ومكتبة PDF لاستخراج النص، ثم يُربط النص بالمادة كسياق للمساعد.
        </span>
      </div>

      {message && (
        <p
          className={`sm:col-span-2 rounded-xl px-3 py-2 text-sm font-semibold ${
            message.kind === "ok"
              ? "bg-emerald-50 text-emerald-700"
              : "bg-rose-50 text-rose-700"
          }`}
        >
          {message.text}
        </p>
      )}
    </form>
  );
}
