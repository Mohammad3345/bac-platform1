import { AI_CACHE_TTL_MS, getConfig, hasAiKey } from "./config";
import { sha256, uid } from "./crypto";
import { aiCache, aiLogs, nowIso } from "./db";
import type { Book, Lesson } from "./types";

/**
 * نص الـ System Prompt الإلزامي (كما هو مطلوب حرفيًا في مواصفات المنصة).
 */
export const SYSTEM_PROMPT =
  "أنت معلم مساعد لطلاب الصف الثاني الثانوي (نظام البكالوريا المصرية). قواعدك: 1) لا تعطِ الإجابة النهائية مباشرة أبدًا؛ اشرح الخطوات واسأل الطالب سؤالًا وسيطًا. 2) استخدم لغة عربية فصحى مبسطة وأمثلة من الحياة اليومية. 3) إذا كان السؤال خارج المنهج، قل ذلك بصراحة. 4) إذا لم تكن متأكدًا، اعترف بعدم اليقين.";

export type AiKind = "chat" | "summary" | "exam";

export type AiMeta = {
  cached: boolean;
  model: string;
  mode: "ai" | "local";
};

/* ------------------------------ أدوات مساعدة ------------------------------ */

export function buildCacheKey(
  systemPrompt: string,
  userMessage: string,
  lessonId: string | null,
): string {
  return sha256(`${systemPrompt}\n---\n${userMessage}\n---\nlesson:${lessonId ?? "none"}`);
}

export function buildPromptHash(systemPrompt: string, userMessage: string): string {
  return sha256(`${systemPrompt}\n---\n${userMessage}`);
}

export function buildContextText(
  lesson: Lesson | null,
  books: Book[],
  limits = { lesson: 4000, book: 2500, total: 9000 },
): string {
  const parts: string[] = [];
  if (lesson) {
    parts.push(`### الدرس الحالي: ${lesson.title}\n${clip(lesson.content, limits.lesson)}`);
  }
  const usableBooks = books.filter((book) => book.status === "ready" && book.text.length > 0);
  for (const book of usableBooks.slice(0, 3)) {
    parts.push(`### كتاب مرتبط: ${book.title}\n${clip(book.text, limits.book)}`);
  }
  return clip(parts.join("\n\n"), limits.total);
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n… (تم اقتصاص جزء من المحتوى)`;
}

/** استخراج أول كائن JSON من رد النموذج */
export function extractJson<T>(raw: string): T | null {
  if (!raw) return null;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates: string[] = [];
  if (fenced?.[1]) candidates.push(fenced[1]);
  candidates.push(raw);

  for (const candidate of candidates) {
    const trimmed = candidate.trim();
    const start = trimmed.indexOf("{");
    const startArr = trimmed.indexOf("[");
    const from = start === -1 ? startArr : startArr === -1 ? start : Math.min(start, startArr);
    if (from === -1) continue;
    for (let end = trimmed.length; end > from; end -= 1) {
      const slice = trimmed.slice(from, end);
      try {
        return JSON.parse(slice) as T;
      } catch {
        /* نجرّب أقصر */
      }
    }
  }
  return null;
}

/* -------------------------------- استدعاء المزوّد -------------------------------- */

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

async function callProvider(messages: ChatMessage[]): Promise<string> {
  const config = getConfig();
  const url = `${config.aiBaseUrl}chat/completions`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.aiApiKey}`,
    },
    body: JSON.stringify({
      model: config.aiModel,
      messages,
      temperature: 0.4,
      max_tokens: 1600,
    }),
    signal: AbortSignal.timeout(28000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`AI ${response.status}: ${body.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("رد فارغ من مزوّد الذكاء الاصطناعي");
  return content;
}

/* ------------------------------- طبقة الكاش ------------------------------- */

type ResolveParams = {
  kind: AiKind;
  userId: string | null;
  subjectId: string | null;
  lessonId: string | null;
  userMessage: string;
  context: string;
  localFallback: () => string;
  temperature?: number;
};

type ResolveResult = { text: string } & AiMeta;

/**
 * قبل أي استدعاء AI: افحص الكاش → إن وُجدت استجابة سارية أرجعها بدون استدعاء.
 * بعد كل استدعاء ناجح: خزّن الاستجابة بصلاحية 30 يومًا.
 */
export async function resolveAi(params: ResolveParams): Promise<ResolveResult> {
  const config = getConfig();
  const cacheKey = buildCacheKey(SYSTEM_PROMPT, params.userMessage, params.lessonId);
  const promptHash = buildPromptHash(SYSTEM_PROMPT, params.userMessage);
  const now = Date.now();

  const rows = await aiCache.all();
  const hit = rows.find(
    (row) => row.cacheKey === cacheKey && new Date(row.expiresAt).getTime() > now,
  );

  if (hit) {
    await aiCache.update(hit.id, { hitCount: hit.hitCount + 1 });
    await logAiCall(params, true, hit.model);
    return { text: hit.responseText, cached: true, model: hit.model, mode: rowMode(hit.model) };
  }

  let text = "";
  let model = config.aiModel;

  if (hasAiKey()) {
    try {
      const userContent = params.context
        ? `سياق من المنهج:\n${params.context}\n\nطلب الطالب/المهمة:\n${params.userMessage}`
        : params.userMessage;
      text = await callProvider([
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ]);
    } catch (error) {
      console.error("[ai] فشل استدعاء المزوّد، سيتم استخدام المعلم المحلي:", error);
      text = params.localFallback();
      model = "local-fallback";
    }
  } else {
    text = params.localFallback();
    model = "local-fallback";
  }

  // تنظيف أي نسخة منتهية بنفس المفتاح قبل التخزين
  const expired = rows.filter((row) => row.cacheKey === cacheKey);
  for (const row of expired) await aiCache.remove(row.id);

  await aiCache.insert({
    id: uid("cache"),
    cacheKey,
    promptHash,
    responseText: text,
    model,
    subjectId: params.subjectId,
    lessonId: params.lessonId,
    createdAt: nowIso(),
    expiresAt: new Date(Date.now() + AI_CACHE_TTL_MS).toISOString(),
    hitCount: 0,
  });

  await logAiCall(params, false, model);
  return { text, cached: false, model, mode: rowMode(model) };
}

function rowMode(model: string): "ai" | "local" {
  return model === "local-fallback" ? "local" : "ai";
}

async function logAiCall(params: ResolveParams, cached: boolean, model: string): Promise<void> {
  try {
    await aiLogs.insert({
      id: uid("log"),
      userId: params.userId,
      kind: params.kind,
      cached,
      model,
      subjectId: params.subjectId,
      createdAt: nowIso(),
    });
  } catch (error) {
    console.error("[ai] تعذّر تسجيل الاستدعاء:", error);
  }
}

/* ---------------------------- المساعد داخل الدرس ---------------------------- */

export async function chatWithTeacher(params: {
  userId: string | null;
  subjectId: string | null;
  lesson: Lesson | null;
  books: Book[];
  question: string;
}): Promise<{ text: string } & AiMeta> {
  const context = buildContextText(params.lesson, params.books);
  const result = await resolveAi({
    kind: "chat",
    userId: params.userId,
    subjectId: params.subjectId,
    lessonId: params.lesson?.id ?? null,
    userMessage: params.question,
    context,
    localFallback: () => localTeacherReply(params.question, params.lesson, params.books),
  });
  return { text: result.text, cached: result.cached, model: result.model, mode: result.mode };
}

/* -------------------------------- التلخيص -------------------------------- */

export type LessonSummary = {
  points: string[];
  terms: { term: string; meaning: string }[];
};

export async function summarizeLesson(params: {
  userId: string | null;
  lesson: Lesson;
  books: Book[];
}): Promise<LessonSummary & AiMeta> {
  const userMessage =
    "لخّص الدرس الحالي في 5 نقاط قصيرة و3 مصطلحات مهمة مع معنى كل مصطلح، وأعد النتيجة بصيغة JSON فقط بالشكل: {\"points\":[\"...\"],\"terms\":[{\"term\":\"...\",\"meaning\":\"...\"}]}";
  const context = buildContextText(params.lesson, params.books);
  const result = await resolveAi({
    kind: "summary",
    userId: params.userId,
    subjectId: params.lesson.subjectId,
    lessonId: params.lesson.id,
    userMessage,
    context,
    localFallback: () => JSON.stringify(localSummary(params.lesson)),
  });

  const parsed = extractJson<LessonSummary>(result.text);
  const summary =
    parsed && Array.isArray(parsed.points) && parsed.points.length > 0
      ? {
          points: parsed.points.slice(0, 6).map(String),
          terms: (parsed.terms ?? [])
            .slice(0, 4)
            .map((item) => ({ term: String(item.term ?? ""), meaning: String(item.meaning ?? "") })),
        }
      : localSummary(params.lesson);

  return { ...summary, cached: result.cached, model: result.model, mode: result.mode };
}

/* -------------------------------- امتحان AI -------------------------------- */

export type AiExamQuestion = {
  type: "mcq" | "essay";
  prompt: string;
  options: string[];
  correctIndex: number | null;
  explanation: string;
  concept: string;
};

export type AiExam = { questions: AiExamQuestion[] };

export async function generateAiExam(params: {
  userId: string | null;
  subjectId: string;
  lesson: Lesson | null;
  books: Book[];
  count: number;
  fallback: AiExam;
}): Promise<AiExam & AiMeta> {
  const count = Math.min(10, Math.max(5, params.count));
  const userMessage = `ولّد امتحانًا من ${count} أسئلة (6 اختيار من متعدد على الأقل + سؤال أو سؤالان مقاليان) من محتوى الدرس والكتب المرفقة، مع شرح الإجابة لكل سؤال. أعد JSON فقط بالشكل: {"questions":[{"type":"mcq","prompt":"...","options":["أ","ب","ج","د"],"correctIndex":0,"explanation":"...","concept":"..."},{"type":"essay","prompt":"...","options":[],"correctIndex":null,"explanation":"عناصر الإجابة النموذجية","concept":"..."}]}`;

  const context = buildContextText(params.lesson, params.books, {
    lesson: 3500,
    book: 2000,
    total: 7000,
  });

  const result = await resolveAi({
    kind: "exam",
    userId: params.userId,
    subjectId: params.subjectId,
    lessonId: params.lesson?.id ?? null,
    userMessage,
    context,
    localFallback: () => JSON.stringify(params.fallback),
  });

  const parsed = extractJson<AiExam>(result.text);
  const questions = sanitizeExam(parsed?.questions);
  const finalQuestions = questions.length >= 3 ? questions : params.fallback.questions;

  return {
    questions: finalQuestions.slice(0, 10),
    cached: result.cached,
    model: result.model,
    mode: result.mode,
  };
}

export function sanitizeExam(input: unknown): AiExamQuestion[] {
  if (!Array.isArray(input)) return [];
  const out: AiExamQuestion[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const type = item.type === "essay" ? "essay" : "mcq";
    const prompt = String(item.prompt ?? "").trim();
    if (prompt.length < 5) continue;
    const options = Array.isArray(item.options) ? item.options.map((option) => String(option)) : [];
    if (type === "mcq" && options.length < 2) continue;
    const rawIndex = Number(item.correctIndex);
    const correctIndex =
      type === "mcq" && Number.isInteger(rawIndex) && rawIndex >= 0 && rawIndex < options.length
        ? rawIndex
        : type === "mcq"
          ? 0
          : null;
    out.push({
      type,
      prompt,
      options: type === "mcq" ? options.slice(0, 6) : [],
      correctIndex,
      explanation: String(item.explanation ?? "راجع الدرس جيدًا لهذا المفهوم.").trim(),
      concept: String(item.concept ?? "مفهوم من الدرس").trim() || "مفهوم من الدرس",
    });
  }
  return out;
}

/* ------------------------- المعلم المحلي الاحتياطي ------------------------- */

const STOP_WORDS = new Set([
  "من", "في", "على", "عن", "إلى", "الى", "ما", "هل", "كيف", "لماذا", "هو", "هي", "أن", "ان",
  "التي", "الذي", "هذا", "هذه", "ثم", "أو", "او", "مع", "لا", "قد", "كل", "بين", "عند", "بعد",
  "قبل", "لكن", "حتى", "إن", "اذا", "إذا", "يا", "أنا", "انت", "أنت", "the", "and", "for",
]);

function keywords(text: string): string[] {
  return text
    .replace(/[^\u0621-\u064A0-9a-zA-Z\s]/g, " ")
    .split(/\s+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word));
}

function overlapScore(question: string, source: string): number {
  const qWords = new Set(keywords(question));
  if (qWords.size === 0) return 0;
  const srcWords = new Set(keywords(source));
  let score = 0;
  for (const word of qWords) if (srcWords.has(word)) score += 1;
  return score / qWords.size;
}

function lessonSnippets(lesson: Lesson | null, limit = 4): string[] {
  if (!lesson) return [];
  const lines = lesson.content.split("\n");
  const bullets = lines
    .filter((line) => /^[-*•]\s+/.test(line.trim()) || /^##\s+/.test(line.trim()))
    .map((line) => line.replace(/^[-*•]\s+/, "").replace(/^##\s+/, "").trim())
    .filter(Boolean);
  const pool = bullets.length > 0 ? bullets : lines.filter((line) => line.trim().length > 30);
  return pool.slice(0, limit).map((line) => line.replace(/\*\*/g, ""));
}

export function localTeacherReply(
  question: string,
  lesson: Lesson | null,
  books: Book[],
): string {
  const contextText = [
    lesson ? `${lesson.title}\n${lesson.content}` : "",
    ...books.filter((book) => book.status === "ready").map((book) => book.text.slice(0, 2000)),
  ].join("\n");

  const isPlaceholder = question.trim() === "__fallback__";
  if (isPlaceholder) {
    return localStarter(lesson, books);
  }

  const score = contextText ? overlapScore(question, contextText) : 0;
  const snippets = lessonSnippets(lesson, 4);
  const firstSnippet = snippets[0] ?? "المفهوم الأساسي في هذا الدرس";

  if (score < 0.12) {
    return [
      "**ملاحظة مهمة**: هذا السؤال يبدو خارج نطاق المنهج المتاح لديّ في هذا الدرس والكتب المرتبطة به، لذلك لن أخمّن إجابة قد تكون غير دقيقة.",
      "",
      "أقترح أن تبدأ بسؤال من داخل الدرس الحالي، مثل:",
      `- ما الفكرة الأساسية في «${lesson?.title ?? "الدرس الحالي"}»؟`,
      "",
      "**سؤال وسيط**: لو ربطنا سؤالك بمحتوى الدرس، أي جزء منه تريد أن نبدأ به معًا؟",
      "",
      "> تنبيه: هذه إجابة المعلم المحلي الاحتياطي لأن مفتاح الذكاء الاصطناعي غير متوفر في البيئة الحالية.",
    ].join("\n");
  }

  return [
    "لن أُعطيك الإجابة النهائية مباشرة، بل سنصل إليها معًا خطوة بخطوة.",
    "",
    "**الخطوة الأولى — تأمّل المفهوم**:",
    `في الدرس نقرأ: «${firstSnippet}». ما الذي تلاحظه في هذه العبارة؟`,
    "",
    "**الخطوة الثانية — ربط بالمثال**:",
    `تخيّل موقفًا من حياتك اليومية يشبه هذا المفهوم. اكتب مثالًا واحدًا بكلماتك.`,
    "",
    "**الخطوة الثالثة — السؤال الوسيط**:",
    `إذا كان المفهوم يعتمد على علاقة بين عنصرين، فما العنصر الذي يتغيّر أولًا برأيك في سؤالك: «${question.slice(0, 120)}»؟`,
    "",
    "**تلميح للتفكير**:",
    ...snippets.slice(1, 3).map((snippet) => `- ${snippet}`),
    "",
    "أجب عن السؤال الوسيط، وسأصحّح مسار تفكيرك خطوة بخطوة حتى تصل للإجابة بنفسك.",
    "",
    "> (معلم محلي احتياطي — يعمل بدون AI_API_KEY.)",
  ].join("\n");
}

function localStarter(lesson: Lesson | null, books: Book[]): string {
  const snippets = lessonSnippets(lesson, 3);
  return [
    `أهلًا بك! سنذاكر «${lesson?.title ?? "الدرس الحالي"}» معًا.`,
    "",
    "**خطة العمل**:",
    ...snippets.map((snippet, index) => `${index + 1}. ${snippet}`),
    "",
    books.length
      ? `لدينا ${books.length} كتابًا مرتبطًا بالمادة، ويمكنني أن أسألك من محتواها أيضًا.`
      : "لا توجد كتب مرفوعة لهذه المادة بعد، وسنعتمد على محتوى الدرس.",
    "",
    "**سؤال البداية**: ما أول شيء فهمته من الدرس؟ وما النقطة التي ما زالت غامضة؟",
    "",
    "> (معلم محلي احتياطي — يعمل بدون AI_API_KEY.)",
  ].join("\n");
}

export function localSummary(lesson: Lesson): LessonSummary {
  const lines = lesson.content.split("\n").map((line) => line.trim()).filter(Boolean);
  const bullets = lines
    .filter((line) => /^[-*•]\s+/.test(line))
    .map((line) => line.replace(/^[-*•]\s+/, "").replace(/\*\*/g, "").trim());
  const headings = lines
    .filter((line) => /^#{2,3}\s+/.test(line))
    .map((line) => line.replace(/^#{2,3}\s+/, "").trim());
  const sentences = lines
    .filter((line) => !/^[#>]/.test(line) && line.length > 20)
    .flatMap((line) => line.split(/[.!؟]\s/))
    .map((part) => part.replace(/\*\*/g, "").trim())
    .filter((part) => part.length > 15);

  const pool = [...bullets, ...headings, ...sentences];
  const points: string[] = [];
  for (const item of pool) {
    if (points.length >= 5) break;
    if (!points.some((existing) => existing === item)) points.push(item.slice(0, 180));
  }
  while (points.length < 5) {
    points.push(`راجع الفكرة الأساسية رقم ${points.length + 1} من درس «${lesson.title}».`);
  }

  const termSource = [
    ...Array.from(lesson.content.matchAll(/\*\*(.+?)\*\*/g)).map((match) => match[1].trim()),
    ...headings,
  ].filter((term) => term.length > 1 && term.length < 40);

  const terms: { term: string; meaning: string }[] = [];
  for (const term of termSource) {
    if (terms.length >= 3) break;
    if (terms.some((item) => item.term === term)) continue;
    const line = lines.find((line) => line.includes(term)) ?? "";
    const meaning = line
      .replace(/\*\*/g, "")
      .replace(/^[-*•]\s+/, "")
      .replace(`${term}:`, "")
      .replace(term, "")
      .replace(/^[:\-–—\s]+/, "")
      .trim();
    terms.push({
      term,
      meaning: meaning.length > 8 ? meaning.slice(0, 160) : `مصطلح محوري في درس «${lesson.title}».`,
    });
  }
  while (terms.length < 3) {
    terms.push({
      term: `مفهوم ${terms.length + 1} في الدرس`,
      meaning: `راجع التعريف الوارد في درس «${lesson.title}» ثم اكتبه بأسلوبك.`,
    });
  }

  return { points: points.slice(0, 5), terms: terms.slice(0, 3) };
}
