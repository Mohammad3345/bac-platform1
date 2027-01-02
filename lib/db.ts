import { loadCollection, saveCollection, storageDriver } from "./store";
import { getConfig } from "./config";
import { hashPassword, uid } from "./crypto";
import { SEED_SUBJECTS } from "./seed/subjects";
import { SEED_LESSONS } from "./seed/lessons";
import { SEED_QUESTIONS } from "./seed/questions";
import type {
  AdminAuditEntry,
  AiCacheRow,
  AiLog,
  AiProviderStatus,
  Attempt,
  Book,
  CollectionName,
  Lesson,
  Mistake,
  Question,
  Subject,
  User,
} from "./types";

export const ADMIN_DEFAULT_PASSWORD = "Admin@1234";
export const DEMO_STUDENT_EMAIL = "student@bac.test";
export const DEMO_STUDENT_PASSWORD = "Student@123";

export function nowIso(): string {
  return new Date().toISOString();
}

export function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString();
}

/* ------------------------------- المهيّئات ------------------------------- */

type HasId = { id: string };

function collection<T extends HasId>(name: CollectionName) {
  return {
    name,
    async all(): Promise<T[]> {
      await ensureSeeded();
      return loadCollection<T>(name);
    },
    async find(predicate: (row: T) => boolean): Promise<T[]> {
      const rows = await this.all();
      return rows.filter(predicate);
    },
    async byId(id: string): Promise<T | null> {
      const rows = await this.all();
      return rows.find((row) => row.id === id) ?? null;
    },
    async count(): Promise<number> {
      return (await this.all()).length;
    },
    async insert(row: T): Promise<T> {
      const rows = await this.all();
      rows.push(row);
      await saveCollection(name, rows);
      return row;
    },
    async insertMany(newRows: T[]): Promise<void> {
      if (!newRows.length) return;
      const rows = await this.all();
      rows.push(...newRows);
      await saveCollection(name, rows);
    },
    async update(id: string, patch: Partial<T>): Promise<T | null> {
      const rows = await this.all();
      const index = rows.findIndex((row) => row.id === id);
      if (index === -1) return null;
      rows[index] = { ...rows[index], ...patch };
      await saveCollection(name, rows);
      return rows[index];
    },
    async remove(id: string): Promise<boolean> {
      const rows = await this.all();
      const next = rows.filter((row) => row.id !== id);
      if (next.length === rows.length) return false;
      await saveCollection(name, next);
      return true;
    },
    async removeWhere(predicate: (row: T) => boolean): Promise<number> {
      const rows = await this.all();
      const next = rows.filter((row) => !predicate(row));
      await saveCollection(name, next);
      return rows.length - next.length;
    },
    async replaceAll(rows: T[]): Promise<void> {
      await saveCollection(name, rows);
    },
  };
}

export const users = collection<User>("users");
export const subjects = collection<Subject>("subjects");
export const lessons = collection<Lesson>("lessons");
export const questions = collection<Question>("questions");
export const books = collection<Book>("books");
export const attempts = collection<Attempt>("attempts");
export const mistakes = collection<Mistake>("mistakes");
export const aiCache = collection<AiCacheRow>("ai_cache");
export const aiLogs = collection<AiLog>("ai_logs");
export const aiProviderStatus = collection<AiProviderStatus>("ai_provider_status");
/** جدول admin_audit_log — سجل كل عمليات ترقية/إلغاء الأدمن */
export const adminAuditLog = collection<AdminAuditEntry>("admin_audit_log");

/* -------------------------------- البذر -------------------------------- */

let seedPromise: Promise<void> | null = null;

export function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((error) => {
      seedPromise = null;
      throw error;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const config = getConfig();
  const now = nowIso();

  /* --- المواد --- */
  const existingSubjects = await loadCollection<Subject>("subjects");
  if (existingSubjects.length === 0) {
    await saveCollection<Subject>(
      "subjects",
      SEED_SUBJECTS.map((subject) => ({ ...subject, createdAt: now })),
    );
  }

  /* --- الدروس --- */
  const existingLessons = await loadCollection<Lesson>("lessons");
  if (existingLessons.length === 0) {
    await saveCollection<Lesson>(
      "lessons",
      SEED_LESSONS.map((lesson) => ({
        ...lesson,
        createdAt: now,
        updatedAt: now,
      })),
    );
  }

  /* --- الأسئلة --- */
  const existingQuestions = await loadCollection<Question>("questions");
  if (existingQuestions.length === 0) {
    await saveCollection<Question>(
      "questions",
      SEED_QUESTIONS.map((question) => ({
        ...question,
        type: "mcq" as const,
        createdBy: "seed" as const,
        createdAt: now,
      })),
    );
  }

  /* --- المستخدمون --- */
  const existingUsers = await loadCollection<User>("users");
  const nextUsers = [...existingUsers];

  if (config.adminEmail && !nextUsers.some((user) => user.email === config.adminEmail)) {
    nextUsers.push({
      id: "usr_admin",
      name: "أ. محمد المعرّف (أدمن)",
      email: config.adminEmail,
      passwordHash: hashPassword(ADMIN_DEFAULT_PASSWORD),
      role: "admin",
      track: "medicine",
      createdAt: now,
    });
  }

  // تطبيع الأدوار: أي قيمة غير 'admin' أو المفقودة تُعتبر 'student' (القيمة الافتراضية)
  for (const user of nextUsers) {
    const role = (user as { role?: string }).role;
    if (role !== "admin" && role !== "student") user.role = "student";
  }

  // ترقية تلقائية لأي حساب يحمل بريد الأدمن (مسار الاسترجاع الأولي)
  if (config.adminEmail) {
    for (const user of nextUsers) {
      if (user.email.toLowerCase() === config.adminEmail && user.role !== "admin") {
        user.role = "admin";
      }
    }
  }

  if (!nextUsers.some((user) => user.email === DEMO_STUDENT_EMAIL)) {
    nextUsers.push({
      id: "usr_demo",
      name: "طالب تجريبي",
      email: DEMO_STUDENT_EMAIL,
      passwordHash: hashPassword(DEMO_STUDENT_PASSWORD),
      role: "student",
      track: "medicine",
      createdAt: daysFromNow(-9),
      lastLoginAt: daysFromNow(-1),
    });
  }

  if (nextUsers.length !== existingUsers.length) {
    await saveCollection<User>("users", nextUsers);
  } else {
    const changed = nextUsers.some(
      (user, index) => user.role !== existingUsers[index]?.role,
    );
    if (changed) await saveCollection<User>("users", nextUsers);
  }

  /* --- كتاب تجريبي للغة العربية (لتوضيح ميزة الكتب والاستخراج) --- */
  const existingBooks = await loadCollection<Book>("books");
  if (existingBooks.length === 0) {
    const sampleText = [
      "ملخص البلاغة — التشبيه والاستعارة (نص تجريبي مستخرج من كتاب المادة).",
      "",
      "التشبيه: عقد مماثلة بين شيئين اشتركا في صفة، وأركانه: المشبه، والمشبه به، وأداة التشبيه، ووجه الشبه.",
      "أنواع التشبيه: مرسل (ذكرت الأداة)، مؤكد (حذفت الأداة)، مجمل (حذف وجه الشبه)، مفصل (ذكر وجه الشبه)، بليغ (حذفت الأداة ووجه الشبه معًا مثل: أنت شمس)، تمثيلي (وجه الشبه صورة مركبة مثل: العلم بلا عمل كالشجر بلا ثمر).",
      "الاستعارة: تشبيه حذف أحد طرفيه مع نقل الصفة؛ استعارة تصريحية إذا صُرّح بالمشبه به، ومَكنيّة إذا حُذف المشبه به وبقيت صفته.",
      "قيمة الصورة البيانية: تجسيد المعنوي، إبراز المعنى وتقويته، وإثارة انفعال القارئ وإشراك خياله.",
    ].join("\n");
    await saveCollection<Book>("books", [
      {
        id: "book_arabic_balagha",
        subjectId: "sub_arabic",
        title: "ملخص البلاغة — التشبيه والاستعارة",
        fileName: "balagha-summary.txt",
        mimeType: "text/plain",
        size: sampleText.length,
        text: sampleText,
        charCount: sampleText.length,
        status: "ready",
        uploadedAt: daysFromNow(-6),
      },
    ]);
  }

  /* --- بيانات تجريبية للطالب (محاولات + دفتر أخطاء) --- */
  const existingAttempts = await loadCollection<Attempt>("attempts");
  if (existingAttempts.length === 0) {
    const demo = nextUsers.find((user) => user.email === DEMO_STUDENT_EMAIL);
    if (demo) {
      const arabicQuestions = SEED_QUESTIONS.filter((item) => item.subjectId === "sub_arabic");
      await saveCollection<Attempt>("attempts", [
        {
          id: uid("att"),
          userId: demo.id,
          subjectId: "sub_arabic",
          lessonId: "les_ar_tashbeeh",
          mode: "lesson",
          score: 3,
          total: 5,
          createdAt: daysFromNow(-4),
          questions: arabicQuestions.slice(0, 5).map((item, index) => ({
            questionId: item.id,
            prompt: item.prompt,
            options: item.options,
            correctIndex: item.correctIndex,
            chosenIndex: index === 2 || index === 4 ? (item.correctIndex ?? 0) : item.correctIndex,
            isCorrect: !(index === 2 || index === 4),
            explanation: item.explanation,
            concept: item.concept,
            type: "mcq" as const,
          })),
        },
        {
          id: uid("att"),
          userId: demo.id,
          subjectId: "sub_physics",
          lessonId: "les_ph_motion",
          mode: "quick",
          score: 2,
          total: 2,
          createdAt: daysFromNow(-2),
          questions: SEED_QUESTIONS.filter((item) => item.subjectId === "sub_physics")
            .slice(0, 2)
            .map((item) => ({
              questionId: item.id,
              prompt: item.prompt,
              options: item.options,
              correctIndex: item.correctIndex,
              chosenIndex: item.correctIndex,
              isCorrect: true,
              explanation: item.explanation,
              concept: item.concept,
              type: "mcq" as const,
            })),
        },
      ]);

      const wrongOnes = arabicQuestions.slice(2, 3).concat(arabicQuestions.slice(4, 5));
      await saveCollection<Mistake>(
        "mistakes",
        wrongOnes.map((item, index) => ({
          id: uid("mis"),
          userId: demo.id,
          questionId: item.id,
          subjectId: item.subjectId,
          concept: item.concept,
          prompt: item.prompt,
          explanation: item.explanation,
          correctIndex: item.correctIndex,
          options: item.options,
          wrongCount: index + 1,
          createdAt: daysFromNow(-4),
          lastWrongAt: daysFromNow(-4),
          reviewStage: 0,
          nextReviewAt: daysFromNow(index === 0 ? 0 : 2),
          mastered: false,
        })),
      );
    }
  }
}

/* ---------------------------- مساعدات الاستعلام ---------------------------- */

export async function getUserByEmail(email: string): Promise<User | null> {
  const target = email.trim().toLowerCase();
  const rows = await users.all();
  return rows.find((user) => user.email.toLowerCase() === target) ?? null;
}

export async function getUserById(id: string): Promise<User | null> {
  return users.byId(id);
}

export async function subjectsForTrack(track: string): Promise<Subject[]> {
  const rows = await subjects.all();
  return rows
    .filter(
      (subject) =>
        subject.category !== "track" ||
        subject.tracks.length === 0 ||
        subject.tracks.includes(track as Subject["tracks"][number]),
    )
    .sort((a, b) => a.order - b.order);
}

export async function getSubjectBySlug(slug: string): Promise<Subject | null> {
  const rows = await subjects.all();
  return rows.find((subject) => subject.slug === slug) ?? null;
}

export async function lessonsForSubject(subjectId: string): Promise<Lesson[]> {
  const rows = await lessons.all();
  return rows.filter((lesson) => lesson.subjectId === subjectId).sort((a, b) => a.order - b.order);
}

export async function questionsForSubject(subjectId: string): Promise<Question[]> {
  const rows = await questions.all();
  return rows.filter(
    (question) => question.subjectId === subjectId && question.type === "mcq",
  );
}

export async function questionsForLesson(lessonId: string): Promise<Question[]> {
  const rows = await questions.all();
  return rows.filter((question) => question.lessonId === lessonId && question.type === "mcq");
}

export async function booksForSubject(subjectId: string): Promise<Book[]> {
  const rows = await books.all();
  return rows
    .filter((book) => book.subjectId === subjectId)
    .sort((a, b) => (a.uploadedAt < b.uploadedAt ? 1 : -1));
}

export async function attemptsForUser(userId: string): Promise<Attempt[]> {
  const rows = await attempts.all();
  return rows
    .filter((attempt) => attempt.userId === userId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function mistakesForUser(userId: string): Promise<Mistake[]> {
  const rows = await mistakes.all();
  return rows
    .filter((mistake) => mistake.userId === userId)
    .sort((a, b) => (a.nextReviewAt < b.nextReviewAt ? -1 : 1));
}

/** حذف كاش مادة بالكامل (يُستدعى عند تعديل درس أو كتاب مرتبط بالمادة) */
export async function invalidateSubjectCache(subjectId: string): Promise<number> {
  return aiCache.removeWhere((row) => row.subjectId === subjectId);
}

/** حذف كاش درس محدد */
export async function invalidateLessonCache(lessonId: string): Promise<number> {
  return aiCache.removeWhere((row) => row.lessonId === lessonId);
}

export async function deleteLessonCascade(lessonId: string): Promise<void> {
  await questions.removeWhere((question) => question.lessonId === lessonId);
  await lessons.remove(lessonId);
}

export async function deleteSubjectCascade(subjectId: string): Promise<void> {
  await lessons.removeWhere((lesson) => lesson.subjectId === subjectId);
  await questions.removeWhere((question) => question.subjectId === subjectId);
  await books.removeWhere((book) => book.subjectId === subjectId);
  await invalidateSubjectCache(subjectId);
  await subjects.remove(subjectId);
}

export async function deleteQuestionCascade(questionId: string): Promise<void> {
  await mistakes.removeWhere((mistake) => mistake.questionId === questionId);
  await questions.remove(questionId);
}

/* ------------------------------ إحصائيات عامة ------------------------------ */

export type PlatformStats = {
  users: number;
  newUsersToday: number;
  newUsersWeek: number;
  subjects: number;
  lessons: number;
  questions: number;
  books: number;
  aiCalls: number;
  cacheHits: number;
  cacheHitRate: number;
  cacheEntries: number;
  attempts: number;
  storage: string;
};

export async function platformStats(): Promise<PlatformStats> {
  const [allUsers, allSubjects, allLessons, allQuestions, allBooks, logs, cacheRows, allAttempts] =
    await Promise.all([
      users.all(),
      subjects.all(),
      lessons.all(),
      questions.all(),
      books.all(),
      aiLogs.all(),
      aiCache.all(),
      attempts.all(),
    ]);

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const weekAgo = Date.now() - 7 * 86400000;

  const aiCalls = logs.length;
  const cacheHits = logs.filter((log) => log.cached).length;

  return {
    users: allUsers.length,
    newUsersToday: allUsers.filter((user) => new Date(user.createdAt) >= startOfToday).length,
    newUsersWeek: allUsers.filter((user) => new Date(user.createdAt).getTime() >= weekAgo).length,
    subjects: allSubjects.length,
    lessons: allLessons.length,
    questions: allQuestions.length,
    books: allBooks.length,
    aiCalls,
    cacheHits,
    cacheHitRate: aiCalls === 0 ? 0 : Math.round((cacheHits / aiCalls) * 100),
    cacheEntries: cacheRows.length,
    attempts: allAttempts.length,
    storage: storageDriver(),
  };
}
