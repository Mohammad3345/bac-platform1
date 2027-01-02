import { AI_CACHE_TTL_MS, BUSY_MESSAGE, hasAiKey } from "./config";
import { sha256, uid } from "./crypto";
import { aiCache, aiLogs, nowIso } from "./db";
import { callAI, type AiTaskType } from "./providers";
import type { AiFailureType, AiProviderRef, Book, Lesson } from "./types";

/**
 * نص الـ System Prompt الإلزامي (كما هو مطلوب حرفيًا في مواصفات المنصة).
 */
export const SYSTEM_PROMPT =
  "أنت معلم مساعد لطلاب الصف الثاني الثانوي (نظام البكالوريا المصرية). قواعدك: 1) لا تعطِ الإجابة النهائية مباشرة أبدًا؛ اشرح الخطوات واسأل الطالب سؤالًا وسيطًا. 2) استخدم لغة عربية فصحى مبسطة وأمثلة من الحياة اليومية. 3) إذا كان السؤال خارج المنهج، قل ذلك بصراحة. 4) إذا لم تكن متأكدًا، اعترف بعدم اليقين.";

export type AiKind = "chat" | "summary" | "exam";

/** ai = مزود حقيقي، local = المعلم المحلي الاحتياطي، unavailable = فشل كل المزودين */
export type AiMode = "ai" | "local" | "unavailable";

export type AiMeta = {
  cached: boolean;
  model: string;
  provider: AiProviderRef | null;
  mode: AiMode;
};

/* ------------------------------ أدوات مساعدة ------------------------------ */

export function buildCacheKey(
  systemPrompt: string,
  userMessage: string,
  lessonId: string | null,
  taskType: AiTaskType,
): string {
  return sha256(
    `${systemPrompt}\n---\n${userMessage}\n---\nlesson:${lessonId ?? "none"}\n---\ntask:${taskType}`,
  );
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

/** إزالة أغلفة Markdown (```json … ```) ثم استخراج أول كائن/مصفوفة JSON صالحة */
export function stripCodeFences(raw: string): string {
  let text = (raw ?? "").trim();
  const fenced = text.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  if (fenced?.[1]) text = fenced[1].trim();
  return text
    .replace(/^\uFEFF/, "")
    .replace(/^[^[{\n]*?(?=[{[])/s, "")
    .trim();
}

export function extractJson<T>(raw: string): T | null {
  if (!raw) return null;
  const candidates = [stripCodeFences(raw), raw];

  for (const candidate of candidates) {
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    const objectStart = trimmed.indexOf("{");
    const arrayStart = trimmed.indexOf("[");
    const from =
      objectStart === -1 ? arrayStart : arrayStart === -1 ? objectStart : Math.min(objectStart, arrayStart);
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

/* ------------------------------- طبقة الكاش ------------------------------- */

type ResolveParams<T> = {
  kind: AiKind;
  taskType: AiTaskType;
  userId: string | null;
  subjectId: string | null;
  lessonId: string | null;
  userMessage: string;
  context: string;
  /** يُستخدم فقط عند عدم وجود أي مفتاح مزود (حتى تعمل المعاينة) */
  localFallback: () => string;
  /** مُحلّل اختياري لمهام JSON: إن أعاد null ننتقل للمزود التالي */
  parse?: (text: string) => T | null;
  temperature?: number;
  /** عند فشل Gemini نهائيًا (بعد محاولة إعادة واحدة) → استخدم المعلم المحلي الاحتياطي */
  fallbackOnFailure?: boolean;
};

export type ResolveResult<T> = {
  text: string;
  value: T | null;
  cached: boolean;
  model: string;
  provider: AiProviderRef | null;
  mode: AiMode;
  /** تنبيه مهذّب للطالب (مثال: المساعد مشغول حاليًا → تم استخدام المعلم المحلي) */
  notice?: string | null;
};

/**
 * قبل أي استدعاء: افحص الكاش بمفتاح (system + user + lesson_id + taskType).
 * بعد كل استدعاء ناجح: خزّن الاستجابة 30 يومًا مع provider و model.
 */
async function resolveAi<T = string>(params: ResolveParams<T>): Promise<ResolveResult<T>> {
  const cacheKey = buildCacheKey(SYSTEM_PROMPT, params.userMessage, params.lessonId, params.taskType);
  const promptHash = buildPromptHash(SYSTEM_PROMPT, params.userMessage);
  const now = Date.now();

  const rows = await aiCache.all();
  const hit = rows.find((row) => row.cacheKey === cacheKey && new Date(row.expiresAt).getTime() > now);

  if (hit) {
    await aiCache.update(hit.id, { hitCount: hit.hitCount + 1 });
    const provider: AiProviderRef =
      hit.provider ?? (hit.model === "local-fallback" ? "local" : "gemini-native");
    await logAi({ params, cached: true, provider, model: hit.model, success: true });
    const value = params.parse ? params.parse(hit.responseText) : (hit.responseText as unknown as T);
    return {
      text: hit.responseText,
      value: value ?? null,
      cached: true,
      model: hit.model,
      provider,
      mode: hit.model === "local-fallback" ? "local" : "ai",
    };
  }

  const userContent = params.context
    ? `سياق من المنهج:\n${params.context}\n\nطلب الطالب/المهمة:\n${params.userMessage}`
    : params.userMessage;

  /* --- لا يوجد مفتاح Gemini → المعلم المحلي الاحتياطي --- */
  if (!hasAiKey()) {
    const text = params.localFallback();
    const value = params.parse ? params.parse(text) : (text as unknown as T);
    await storeCache({
      cacheKey,
      promptHash,
      text,
      model: "local-fallback",
      provider: "local",
      subjectId: params.subjectId,
      lessonId: params.lessonId,
      rows,
    });
    await logAi({ params, cached: false, provider: "local", model: "local-fallback", success: true });
    return {
      text,
      value: value ?? null,
      cached: false,
      model: "local-fallback",
      provider: "local",
      mode: "local",
    };
  }

  /* --- استدعاء Gemini (مع إعادة محاولة واحدة عند الفشل) --- */
  const result = await callAI<T>({
    system: SYSTEM_PROMPT,
    user: userContent,
    taskType: params.taskType,
    temperature: params.temperature,
    // مهام JSON (التلخيص والامتحان) تطلب responseMimeType: application/json من Gemini Native API
    json: Boolean(params.parse),
    parse: params.parse,
  });

  if (!result.ok) {
    // لا نُخزّن الفشل في الكاش، ونعيد رسالة عربية آمنة بدون تفاصيل تقنية
    await logAi({
      params,
      cached: false,
      provider: result.hasKey ? "gemini-native" : null,
      model: "",
      success: false,
      errorType: result.errorType,
    });

    // بعد المحاولة والاستدعاء الفاشل: نعود للمعلم المحلي الاحتياطي بدل إظهار خطأ
    if (params.fallbackOnFailure) {
      const localText = params.localFallback();
      const localValue = params.parse ? params.parse(localText) : (localText as unknown as T);
      return {
        text: localText,
        value: localValue ?? null,
        cached: false,
        model: "local-fallback",
        provider: "local",
        mode: "local",
        notice: result.text || BUSY_MESSAGE,
      };
    }

    return {
      text: result.text || BUSY_MESSAGE,
      value: null,
      cached: false,
      model: "",
      provider: null,
      mode: "unavailable",
    };
  }

  await storeCache({
    cacheKey,
    promptHash,
    text: result.text,
    model: result.model,
    provider: result.provider,
    subjectId: params.subjectId,
    lessonId: params.lessonId,
    rows,
  });
  await logAi({
    params,
    cached: false,
    provider: result.provider,
    model: result.model,
    success: true,
    errorType: null,
  });

  return {
    text: result.text,
    value: result.value ?? null,
    cached: false,
    model: result.model,
    provider: result.provider,
    mode: "ai",
  };
}

async function storeCache(input: {
  cacheKey: string;
  promptHash: string;
  text: string;
  model: string;
  provider: AiProviderRef;
  subjectId: string | null;
  lessonId: string | null;
  rows: Awaited<ReturnType<typeof aiCache.all>>;
}): Promise<void> {
  const expired = input.rows.filter((row) => row.cacheKey === input.cacheKey);
  for (const row of expired) await aiCache.remove(row.id);

  await aiCache.insert({
    id: uid("cache"),
    cacheKey: input.cacheKey,
    promptHash: input.promptHash,
    responseText: input.text,
    model: input.model,
    provider: input.provider,
    subjectId: input.subjectId,
    lessonId: input.lessonId,
    createdAt: nowIso(),
    expiresAt: new Date(Date.now() + AI_CACHE_TTL_MS).toISOString(),
    hitCount: 0,
  });
}

async function logAi<T>(input: {
  params: ResolveParams<T>;
  cached: boolean;
  provider: AiProviderRef | null;
  model: string;
  success: boolean;
  errorType?: AiFailureType | null;
}): Promise<void> {
  try {
    await aiLogs.insert({
      id: uid("log"),
      userId: input.params.userId,
      kind: input.params.kind,
      cached: input.cached,
      model: input.model,
      provider: input.provider,
      success: input.success,
      errorType: input.errorType ?? null,
      subjectId: input.params.subjectId,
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
}): Promise<{ text: string; notice?: string | null } & AiMeta> {
  const context = buildContextText(params.lesson, params.books);
  const result = await resolveAi({
    kind: "chat",
    taskType: "chat",
    userId: params.userId,
    subjectId: params.subjectId,
    lessonId: params.lesson?.id ?? null,
    userMessage: params.question,
    context,
    localFallback: () => localTeacherReply(params.question, params.lesson, params.books),
    // 429/500/503/timeout بعد محاولة إعادة واحدة → المعلم المحلي الاحتياطي
    fallbackOnFailure: true,
  });

  return {
    text: result.text,
    cached: result.cached,
    model: result.model,
    provider: result.provider,
    mode: result.mode,
    notice: result.notice ?? null,
  };
}

/* -------------------------------- التلخيص -------------------------------- */

export type LessonSummary = {
  points: string[];
  terms: { term: string; meaning: string }[];
};

function parseSummary(text: string): LessonSummary | null {
  const parsed = extractJson<LessonSummary>(text);
  if (!parsed || !Array.isArray(parsed.points) || parsed.points.length === 0) return null;
  const terms = Array.isArray(parsed.terms)
    ? parsed.terms
        .filter((item) => item && String(item.term ?? "").trim().length > 0)
        .slice(0, 4)
        .map((item) => ({ term: String(item.term), meaning: String(item.meaning ?? "") }))
    : [];
  if (terms.length === 0) return null;
  return { points: parsed.points.slice(0, 6).map(String), terms };
}

export async function summarizeLesson(params: {
  userId: string | null;
  lesson: Lesson;
  books: Book[];
}): Promise<LessonSummary & AiMeta & { unavailable: boolean; notice?: string | null }> {
  const userMessage =
    "لخّص الدرس الحالي في 5 نقاط قصيرة و3 مصطلحات مهمة مع معنى كل مصطلح، وأعد النتيجة بصيغة JSON فقط بالشكل: {\"points\":[\"...\"],\"terms\":[{\"term\":\"...\",\"meaning\":\"...\"}]}";
  const context = buildContextText(params.lesson, params.books);

  const result = await resolveAi<LessonSummary>({
    kind: "summary",
    taskType: "summary",
    userId: params.userId,
    subjectId: params.lesson.subjectId,
    lessonId: params.lesson.id,
    userMessage,
    context,
    localFallback: () => JSON.stringify(localSummary(params.lesson)),
    parse: parseSummary,
    fallbackOnFailure: true,
  });

  if (result.value) {
    return {
      points: result.value.points,
      terms: result.value.terms,
      cached: result.cached,
      model: result.model,
      provider: result.provider,
      mode: result.mode,
      unavailable: false,
      notice: result.notice ?? null,
    };
  }

  // فشل كل المزودين → تلخيص محلي مبني على محتوى الدرس حتى لا تتعطل الصفحة
  const local = localSummary(params.lesson);
  return {
    ...local,
    cached: false,
    model: "local-fallback",
    provider: "local",
    mode: "local",
    unavailable: result.mode === "unavailable",
  };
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
}): Promise<AiExam & AiMeta & { unavailable: boolean; notice?: string | null }> {
  const count = Math.min(10, Math.max(5, params.count));
  const userMessage = `ولّد امتحانًا من ${count} أسئلة (6 اختيار من متعدد على الأقل + سؤال أو سؤالان مقاليان) من محتوى الدرس والكتب المرفقة، مع شرح الإجابة لكل سؤال. أعد JSON فقط بالشكل: {"questions":[{"type":"mcq","prompt":"...","options":["أ","ب","ج","د"],"correctIndex":0,"explanation":"...","concept":"..."},{"type":"essay","prompt":"...","options":[],"correctIndex":null,"explanation":"عناصر الإجابة النموذجية","concept":"..."}]}`;

  const context = buildContextText(params.lesson, params.books, {
    lesson: 3500,
    book: 2000,
    total: 7000,
  });

  const result = await resolveAi<AiExamQuestion[]>({
    kind: "exam",
    taskType: "exam",
    userId: params.userId,
    subjectId: params.subjectId,
    lessonId: params.lesson?.id ?? null,
    userMessage,
    context,
    // عند غياب المفاتيح: نستخدم بنك الأسئلة المحلي
    localFallback: () => JSON.stringify(params.fallback),
    // أي رد غير صالح (JSON تالف/خيارات ناقصة/شرح مفقود) → إعادة محاولة بدرجة حرارة أقل
    parse: (text) => {
      const parsed = extractJson<AiExam>(text);
      const questions = sanitizeExam(parsed?.questions);
      return questions.length >= 3 ? questions : null;
    },
    // 429/500/503/timeout بعد محاولة إعادة واحدة → بنك الأسئلة المحلي
    fallbackOnFailure: true,
  });

  if (result.value && result.value.length > 0) {
    return {
      questions: result.value.slice(0, 10),
      cached: result.cached,
      model: result.model,
      provider: result.provider,
      mode: result.mode,
      unavailable: false,
      notice: result.notice ?? null,
    };
  }

  return {
    questions: params.fallback.questions.slice(0, 10),
    cached: false,
    model: "local-fallback",
    provider: "local",
    mode: "local",
    unavailable: result.mode === "unavailable",
  };
}

/** تحقق صارم: 4 خيارات، correctIndex صحيح، شرح موجود — ويُحتفظ بالصالح فقط */
export function sanitizeExam(input: unknown): AiExamQuestion[] {
  if (!Array.isArray(input)) return [];
  const out: AiExamQuestion[] = [];

  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const type = item.type === "essay" ? "essay" : "mcq";
    const prompt = String(item.prompt ?? "").trim();
    const explanation = String(item.explanation ?? "").trim();
    if (prompt.length < 8) continue;
    if (explanation.length < 3) continue;

    if (type === "mcq") {
      const options = Array.isArray(item.options)
        ? item.options.map((option) => String(option ?? "").trim()).filter((option) => option.length > 0)
        : [];
      // MCQ صالح = 4 خيارات بالضبط وإجابة صحيحة داخل النطاق
      if (options.length !== 4) continue;
      const rawIndex = Number(item.correctIndex);
      if (!Number.isInteger(rawIndex) || rawIndex < 0 || rawIndex > 3) continue;
      out.push({
        type: "mcq",
        prompt,
        options,
        correctIndex: rawIndex,
        explanation,
        concept: String(item.concept ?? "مفهوم من الدرس").trim() || "مفهوم من الدرس",
      });
      continue;
    }

    out.push({
      type: "essay",
      prompt,
      options: [],
      correctIndex: null,
      explanation,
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

export function localTeacherReply(question: string, lesson: Lesson | null, books: Book[]): string {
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
      "> تنبيه: هذه إجابة المعلم المحلي الاحتياطي لأن مزوّدات الذكاء الاصطناعي غير مهيّأة في البيئة الحالية.",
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
    "> (معلم محلي احتياطي — يعمل بدون مفاتيح AI.)",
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
    "> (معلم محلي احتياطي — يعمل بدون مفاتيح AI.)",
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
