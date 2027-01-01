"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { uid } from "@/lib/crypto";
import {
  books,
  booksForSubject,
  deleteLessonCascade,
  deleteQuestionCascade,
  deleteSubjectCascade,
  invalidateLessonCache,
  invalidateSubjectCache,
  lessons,
  nowIso,
  questions,
  subjects,
} from "@/lib/db";
import { slugify } from "@/lib/utils";
import type { Lesson, Question, Subject, SubjectCategory, TrackId } from "@/lib/types";

const TRACK_VALUES: TrackId[] = ["medicine", "engineering", "business", "arts"];

function refreshAdmin(extra?: string[]) {
  revalidatePath("/admin");
  revalidatePath("/admin/subjects");
  revalidatePath("/admin/lessons");
  revalidatePath("/admin/questions");
  revalidatePath("/admin/books");
  revalidatePath("/admin/users");
  revalidatePath("/subjects");
  revalidatePath("/dashboard");
  for (const path of extra ?? []) revalidatePath(path);
}

function str(form: FormData, key: string): string {
  return String(form.get(key) ?? "").trim();
}

function num(form: FormData, key: string, fallback = 0): number {
  const value = Number(form.get(key));
  return Number.isFinite(value) ? value : fallback;
}

/* --------------------------------- المواد --------------------------------- */

export async function createSubjectAction(form: FormData): Promise<void> {
  await requireAdmin();
  const name = str(form, "name");
  if (!name) return;

  const tracks = form.getAll("tracks").map(String).filter((track): track is TrackId =>
    TRACK_VALUES.includes(track as TrackId),
  );

  const slugInput = str(form, "slug") || name;
  const existing = await subjects.all();
  let slug = slugify(slugInput);
  if (existing.some((subject) => subject.slug === slug)) slug = `${slug}-${uid("").slice(0, 4)}`;

  const subject: Subject = {
    id: uid("sub"),
    slug,
    name,
    category: (str(form, "category") as SubjectCategory) || "track",
    tracks,
    description: str(form, "description") || "مادة دراسية جديدة.",
    emoji: str(form, "emoji") || "📘",
    color: str(form, "color") || "#1d6ff0",
    order: num(form, "order", existing.length + 1),
    createdAt: nowIso(),
  };

  await subjects.insert(subject);
  refreshAdmin([`/subjects/${subject.slug}`]);
}

export async function updateSubjectAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = str(form, "id");
  const subject = await subjects.byId(id);
  if (!subject) return;

  const tracks = form.getAll("tracks").map(String).filter((track): track is TrackId =>
    TRACK_VALUES.includes(track as TrackId),
  );
  const name = str(form, "name") || subject.name;
  const slug = str(form, "slug") ? slugify(str(form, "slug")) : subject.slug;

  await subjects.update(id, {
    name,
    slug,
    category: (str(form, "category") as SubjectCategory) || subject.category,
    tracks,
    description: str(form, "description") || subject.description,
    emoji: str(form, "emoji") || subject.emoji,
    color: str(form, "color") || subject.color,
    order: num(form, "order", subject.order),
  });

  // تعديل المادة قد يغيّر سياق الإجابات → امسح كاش المادة
  await invalidateSubjectCache(id);
  refreshAdmin([`/subjects/${slug}`]);
}

export async function deleteSubjectAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = str(form, "id");
  if (!id) return;
  await deleteSubjectCascade(id);
  refreshAdmin();
}

/* --------------------------------- الدروس --------------------------------- */

export async function createLessonAction(form: FormData): Promise<void> {
  await requireAdmin();
  const subjectId = str(form, "subjectId");
  const title = str(form, "title");
  const content = str(form, "content");
  if (!subjectId || !title || !content) return;

  const subjectLessons = await lessons.find((lesson) => lesson.subjectId === subjectId);
  let slug = slugify(str(form, "slug") || title);
  if (subjectLessons.some((lesson) => lesson.slug === slug)) slug = `${slug}-${uid("").slice(0, 4)}`;

  const lesson: Lesson = {
    id: uid("les"),
    subjectId,
    slug,
    title,
    content,
    order: num(form, "order", subjectLessons.length + 1),
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  await lessons.insert(lesson);
  await invalidateSubjectCache(subjectId);
  refreshAdmin();
}

export async function updateLessonAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = str(form, "id");
  const current = await lessons.byId(id);
  if (!current) return;

  const subjectId = str(form, "subjectId") || current.subjectId;
  const title = str(form, "title") || current.title;
  const content = str(form, "content") || current.content;
  const slug = str(form, "slug") ? slugify(str(form, "slug")) : current.slug;

  await lessons.update(id, {
    subjectId,
    title,
    content,
    slug,
    order: num(form, "order", current.order),
    updatedAt: nowIso(),
  });

  // تحديث محتوى درس → احذف كاش الدرس وكاش المادة (المحتوى جزء من سياق الإجابة)
  await invalidateLessonCache(id);
  await invalidateSubjectCache(subjectId);
  if (subjectId !== current.subjectId) await invalidateSubjectCache(current.subjectId);
  refreshAdmin();
}

export async function deleteLessonAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = str(form, "id");
  const current = await lessons.byId(id);
  if (!current) return;
  await deleteLessonCascade(id);
  await invalidateSubjectCache(current.subjectId);
  refreshAdmin();
}

/* --------------------------------- الأسئلة --------------------------------- */

export async function createQuestionAction(form: FormData): Promise<void> {
  await requireAdmin();
  const subjectId = str(form, "subjectId");
  const prompt = str(form, "prompt");
  if (!subjectId || !prompt) return;

  const type = str(form, "type") === "essay" ? "essay" : "mcq";
  const options =
    type === "mcq"
      ? ["option1", "option2", "option3", "option4"]
          .map((key) => str(form, key))
          .filter((option) => option.length > 0)
      : [];

  if (type === "mcq" && options.length < 2) return;

  const correctIndex = type === "mcq" ? Math.min(num(form, "correctIndex", 0), options.length - 1) : null;

  const question: Question = {
    id: uid("q"),
    subjectId,
    lessonId: str(form, "lessonId") || null,
    type,
    prompt,
    options,
    correctIndex,
    explanation: str(form, "explanation") || "راجع الدرس لتوضيح الإجابة.",
    concept: str(form, "concept") || "مفهوم عام",
    difficulty: (str(form, "difficulty") as Question["difficulty"]) || "medium",
    createdBy: "admin",
    createdAt: nowIso(),
  };

  await questions.insert(question);
  refreshAdmin();
}

export async function updateQuestionAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = str(form, "id");
  const current = await questions.byId(id);
  if (!current) return;

  const options = ["option1", "option2", "option3", "option4"]
    .map((key) => str(form, key))
    .filter((option) => option.length > 0);

  await questions.update(id, {
    subjectId: str(form, "subjectId") || current.subjectId,
    lessonId: str(form, "lessonId") || null,
    prompt: str(form, "prompt") || current.prompt,
    options: options.length >= 2 ? options : current.options,
    correctIndex: Math.min(num(form, "correctIndex", current.correctIndex ?? 0), Math.max(0, options.length - 1)),
    explanation: str(form, "explanation") || current.explanation,
    concept: str(form, "concept") || current.concept,
    difficulty: (str(form, "difficulty") as Question["difficulty"]) || current.difficulty,
  });

  refreshAdmin();
}

export async function deleteQuestionAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = str(form, "id");
  if (!id) return;
  await deleteQuestionCascade(id);
  refreshAdmin();
}

/* ---------------------------------- الكتب ---------------------------------- */

export async function deleteBookAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = str(form, "id");
  const book = (await books.all()).find((item) => item.id === id);
  if (!book) return;
  await books.remove(id);
  await invalidateSubjectCache(book.subjectId);
  refreshAdmin();
}

export async function refreshBookStatusAction(form: FormData): Promise<void> {
  await requireAdmin();
  const subjectId = str(form, "subjectId");
  const subjectBooks = await booksForSubject(subjectId);
  for (const book of subjectBooks) {
    if (book.status === "processing") {
      await books.update(book.id, {
        status: book.text.length > 20 ? "ready" : "failed",
        charCount: book.text.length,
      });
    }
  }
  refreshAdmin();
}
