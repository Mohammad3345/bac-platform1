"use client";

import { useRef, useState } from "react";
import MarkdownLite from "./MarkdownLite";

type ChatMessage = { role: "assistant" | "user"; content: string; meta?: string; notice?: string | null };

type Summary = {
  points: string[];
  terms: { term: string; meaning: string }[];
  meta: string;
  notice?: string | null;
};

type AiMode = "ai" | "local" | "unavailable";
type AiProvider = "gemini-native" | "local" | null;

const PROVIDER_LABEL: Record<string, string> = {
  "gemini-native": "🤖 Google Gemini",
  local: "🧑‍🏫 معلم محلي احتياطي",
};

function metaLabel(data: {
  cached: boolean;
  mode: AiMode;
  provider: AiProvider;
  model?: string;
}) {
  const parts = [
    data.mode === "unavailable"
      ? "⏳ المساعد مشغول حاليًا"
      : PROVIDER_LABEL[data.provider ?? "local"] ?? "🤖 مساعد ذكي",
  ];
  if (data.cached) parts.push("⚡ من الكاش");
  return parts.join(" · ");
}

export default function LessonAssistant({
  lessonId,
  subjectId,
  lessonTitle,
}: {
  lessonId: string;
  subjectId: string;
  lessonTitle: string;
}) {
  const [tab, setTab] = useState<"chat" | "summary">("chat");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: `أهلًا بك! سأساعدك في درس «${lessonTitle}» بالقواعد المتفق عليها: **لن أعطيك الإجابة النهائية مباشرة**، بل أشرح الخطوات وأسألك سؤالًا وسيطًا. اسألني عن أي نقطة في الدرس.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  async function send(questionText?: string) {
    const question = (questionText ?? input).trim();
    if (!question || loading) return;
    setError("");
    setInput("");
    setMessages((previous) => [...previous, { role: "user", content: question }]);
    setLoading(true);
    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId, subjectId, question }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        text?: string;
        error?: string;
        cached: boolean;
        mode: AiMode;
        provider: AiProvider;
        model: string;
        notice?: string | null;
      };
      if (!data.ok || !data.text) {
        setError(data.error ?? "تعذّر الحصول على رد المساعد");
        return;
      }
      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content: data.text as string,
          meta: metaLabel({ cached: data.cached, mode: data.mode, provider: data.provider, model: data.model }),
          notice: data.notice ?? null,
        },
      ]);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 60);
    } catch {
      setError("تعذّر الاتصال بالمساعد، حاول مرة أخرى");
    } finally {
      setLoading(false);
    }
  }

  async function generateSummary() {
    setError("");
    setSummaryLoading(true);
    try {
      const response = await fetch("/api/ai/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId, subjectId }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        error?: string;
        points: string[];
        terms: { term: string; meaning: string }[];
        cached: boolean;
        mode: AiMode;
        provider: AiProvider;
        model: string;
        notice?: string | null;
      };
      if (!data.ok) {
        setError(data.error ?? "تعذّر تلخيص الدرس");
        return;
      }
      setSummary({
        points: data.points,
        terms: data.terms,
        meta: metaLabel({ cached: data.cached, mode: data.mode, provider: data.provider, model: data.model }),
        notice: data.notice ?? null,
      });
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setSummaryLoading(false);
    }
  }

  return (
    <section className="card overflow-hidden">
      <div className="flex items-center gap-1 border-b border-slate-100 bg-slate-50/70 px-2 pt-2">
        <button
          type="button"
          onClick={() => setTab("chat")}
          className={`rounded-t-lg px-4 py-2 text-sm font-bold transition ${
            tab === "chat" ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
          }`}
        >
          🤖 المساعد الذكي
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("summary");
            if (!summary) void generateSummary();
          }}
          className={`rounded-t-lg px-4 py-2 text-sm font-bold transition ${
            tab === "summary" ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
          }`}
        >
          📝 تلخيص الدرس
        </button>
      </div>

      {tab === "chat" ? (
        <div className="p-4">
          <div className="max-h-[26rem] space-y-3 overflow-y-auto pe-1">
            {messages.map((message, index) => (
              <div
                key={index}
                className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-7 ${
                    message.role === "user"
                      ? "bg-brand-600 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  {message.role === "user" ? (
                    message.content
                  ) : (
                    <>
                      <MarkdownLite content={message.content} />
                      {message.notice && (
                        <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-semibold leading-5 text-amber-700">
                          {message.notice} — تم الرد من المعلم المحلي الاحتياطي.
                        </p>
                      )}
                      {message.meta && (
                        <p className="mt-2 text-[10px] font-semibold text-slate-400">{message.meta}</p>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
                  <span className="animate-pulse-soft">المساعد يكتب…</span>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {[
              "اشرح لي الفكرة الأساسية في الدرس",
              "أعطني مثالًا من الحياة اليومية",
              "ما الفرق بين المفاهيم المهمة هنا؟",
            ].map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => void send(suggestion)}
                className="chip bg-brand-50 text-brand-700 hover:bg-brand-100"
                disabled={loading}
              >
                {suggestion}
              </button>
            ))}
          </div>

          <form
            className="mt-3 flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <input
              className="input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="اكتب سؤالك عن الدرس…"
              disabled={loading}
            />
            <button type="submit" className="btn-primary shrink-0 px-4" disabled={loading || !input.trim()}>
              إرسال
            </button>
          </form>
          {error && <p className="mt-2 text-xs font-semibold text-rose-600">{error}</p>}
          <p className="mt-2 text-[11px] leading-5 text-slate-400">
            المساعد لا يعطي الإجابة النهائية أبدًا؛ يشرح الخطوات ويسأل سؤالًا وسيطًا. الطلبات تُنفَّذ عبر
            Google Gemini (مع إعادة محاولة واحدة عند الفشل)، والردود تُخزَّن في الكاش ٣٠ يومًا.
          </p>
        </div>
      ) : (
        <div className="p-4">
          {summaryLoading && <p className="text-sm text-slate-500">جارٍ تلخيص الدرس…</p>}
          {!summaryLoading && summary && (
            <div className="space-y-4">
              {summary.notice && (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                  {summary.notice} — تم عرض تلخيص محلي مبني على محتوى الدرس.
                </p>
              )}
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">٥ نقاط أساسية</h3>
                <ol className="mt-2 space-y-1.5 text-sm leading-7 text-slate-700">
                  {summary.points.map((point, index) => (
                    <li key={index} className="flex gap-2">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">
                        {index + 1}
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">٣ مصطلحات</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {summary.terms.map((term, index) => (
                    <div key={index} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                      <p className="text-sm font-bold text-slate-900">{term.term}</p>
                      <p className="mt-1 text-xs leading-6 text-slate-600">{term.meaning}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold text-slate-400">{summary.meta}</p>
                <button type="button" onClick={generateSummary} className="btn-ghost !py-1.5 text-xs">
                  تحديث التلخيص
                </button>
              </div>
            </div>
          )}
          {!summaryLoading && !summary && !error && (
            <button type="button" onClick={generateSummary} className="btn-primary">
              تلخيص الدرس الآن
            </button>
          )}
          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
        </div>
      )}
    </section>
  );
}
