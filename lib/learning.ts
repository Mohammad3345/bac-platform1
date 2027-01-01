import {
  attempts,
  daysFromNow,
  mistakes,
  nowIso,
  questions,
  questionsForLesson,
  questionsForSubject,
} from "./db";
import { uid } from "./crypto";
import type { Attempt, AttemptQuestion, Mistake, Question } from "./types";

/** مراجعة متباعدة مبسطة: أيام الانتظار لكل مرحلة */
export const REVIEW_INTERVALS_DAYS = [1, 2, 4, 7, 14, 30];

export function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function sample<T>(items: T[], count: number): T[] {
  return shuffle(items).slice(0, Math.max(0, count));
}

/** نسخة آمنة للعرض في المتصفح: بدون الإجابة الصحيحة أو الشرح */
export type ClientQuestion = {
  id: string;
  prompt: string;
  options: string[];
  type: "mcq" | "essay";
  concept: string;
  difficulty: Question["difficulty"];
};

export function toClientQuestion(question: Question): ClientQuestion {
  // ملاحظة: لا نُعيد ترتيب الخيارات حتى يبقى رقم الإجابة الصحيحة صحيحًا على الخادم
  return {
    id: question.id,
    prompt: question.prompt,
    options: question.options,
    type: question.type,
    concept: question.concept,
    difficulty: question.difficulty,
  };
}

export async function buildQuiz(options: {
  subjectId: string;
  lessonId?: string | null;
  count: number;
}): Promise<Question[]> {
  const pool = options.lessonId
    ? await questionsForLesson(options.lessonId)
    : await questionsForSubject(options.subjectId);
  const fallbackPool = pool.length ? pool : await questionsForSubject(options.subjectId);
  return sample(fallbackPool, options.count);
}

export type SubmitItem = {
  questionId: string;
  chosenIndex: number | null;
  essayAnswer?: string;
};

export type SubmitResult = {
  attempt: Attempt;
  newMistakes: number;
  correctedMistakes: number;
};

export async function submitAttempt(
  userId: string,
  input: {
    subjectId: string;
    lessonId?: string | null;
    mode: Attempt["mode"];
    items: SubmitItem[];
  },
): Promise<SubmitResult> {
  const bank = await questions.all();
  const bankMap = new Map(bank.map((question) => [question.id, question]));

  const graded: AttemptQuestion[] = [];
  for (const item of input.items) {
    const question = bankMap.get(item.questionId);
    if (!question) continue;

    if (question.type === "essay") {
      graded.push({
        questionId: question.id,
        prompt: question.prompt,
        options: [],
        correctIndex: null,
        chosenIndex: null,
        isCorrect: false,
        explanation: question.explanation,
        concept: question.concept,
        type: "essay",
        essayAnswer: (item.essayAnswer ?? "").slice(0, 2000),
      });
      continue;
    }

    const isCorrect = item.chosenIndex !== null && item.chosenIndex === question.correctIndex;
    graded.push({
      questionId: question.id,
      prompt: question.prompt,
      options: question.options,
      correctIndex: question.correctIndex,
      chosenIndex: item.chosenIndex,
      isCorrect,
      explanation: question.explanation,
      concept: question.concept,
      type: "mcq",
    });
  }

  const mcqItems = graded.filter((item) => item.type === "mcq");
  const score = mcqItems.filter((item) => item.isCorrect).length;

  const attempt: Attempt = {
    id: uid("att"),
    userId,
    subjectId: input.subjectId,
    lessonId: input.lessonId ?? null,
    mode: input.mode,
    questions: graded,
    score,
    total: mcqItems.length,
    createdAt: nowIso(),
  };

  await attempts.insert(attempt);

  /* ----------------------- دفتر الأخطاء + المراجعة المتباعدة ----------------------- */
  const { newMistakes, correctedMistakes } = await applyMistakes(
    userId,
    graded,
    bankMap,
  );

  return { attempt, newMistakes, correctedMistakes };
}

async function applyMistakes(
  userId: string,
  graded: AttemptQuestion[],
  bankMap: Map<string, Question>,
): Promise<{ newMistakes: number; correctedMistakes: number }> {
  const existing = await mistakes.find((mistake) => mistake.userId === userId);
  const byQuestion = new Map(existing.map((mistake) => [mistake.questionId, mistake]));
  let newMistakes = 0;
  let correctedMistakes = 0;

  for (const item of graded) {
    if (item.type !== "mcq" || !item.questionId) continue;
    const question = bankMap.get(item.questionId);
    if (!question) continue;
    const current = byQuestion.get(item.questionId);

    if (!item.isCorrect) {
      if (current) {
        const wrongCount = current.wrongCount + 1;
        await mistakes.update(current.id, {
          wrongCount,
          lastWrongAt: nowIso(),
          // كل خطأ جديد يعيد المراجعة إلى أول مرحلة
          reviewStage: 0,
          nextReviewAt: daysFromNow(REVIEW_INTERVALS_DAYS[0]),
          mastered: false,
        });
      } else {
        newMistakes += 1;
        await mistakes.insert({
          id: uid("mis"),
          userId,
          questionId: question.id,
          subjectId: question.subjectId,
          concept: question.concept,
          prompt: question.prompt,
          explanation: question.explanation,
          correctIndex: question.correctIndex,
          options: question.options,
          wrongCount: 1,
          createdAt: nowIso(),
          lastWrongAt: nowIso(),
          reviewStage: 0,
          nextReviewAt: daysFromNow(REVIEW_INTERVALS_DAYS[0]),
          mastered: false,
        });
      }
    } else if (current && !current.mastered) {
      correctedMistakes += 1;
    }
  }

  return { newMistakes, correctedMistakes };
}

/** مراجعة سؤال من دفتر الأخطاء (بطاقات المراجعة) */
export async function reviewMistakeCard(
  userId: string,
  mistakeId: string,
  knewIt: boolean,
): Promise<Mistake | null> {
  const rows = await mistakes.all();
  const current = rows.find((row) => row.id === mistakeId && row.userId === userId);
  if (!current) return null;

  const nextStage = knewIt
    ? Math.min(current.reviewStage + 1, REVIEW_INTERVALS_DAYS.length - 1)
    : 0;
  const mastered = knewIt && current.reviewStage + 1 >= REVIEW_INTERVALS_DAYS.length;

  return mistakes.update(current.id, {
    reviewStage: nextStage,
    nextReviewAt: daysFromNow(REVIEW_INTERVALS_DAYS[nextStage] ?? 1),
    mastered,
    lastWrongAt: knewIt ? current.lastWrongAt : nowIso(),
    wrongCount: knewIt ? current.wrongCount : current.wrongCount + 1,
  });
}

export function isDueToday(nextReviewAt: string): boolean {
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  return new Date(nextReviewAt).getTime() <= end.getTime();
}

export type StudentStats = {
  attempts: number;
  averageScore: number;
  totalQuestionsAnswered: number;
  totalCorrect: number;
  mistakes: number;
  dueReviews: number;
  masteredMistakes: number;
  lastAttempt: Attempt | null;
};

export async function studentStats(userId: string): Promise<StudentStats> {
  const [userAttempts, userMistakes] = await Promise.all([
    attempts.find((attempt) => attempt.userId === userId),
    mistakes.find((mistake) => mistake.userId === userId),
  ]);

  const sortedAttempts = userAttempts.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const totalQuestionsAnswered = sortedAttempts.reduce((sum, item) => sum + item.total, 0);
  const totalCorrect = sortedAttempts.reduce((sum, item) => sum + item.score, 0);
  const averageScore =
    totalQuestionsAnswered === 0
      ? 0
      : Math.round((totalCorrect / totalQuestionsAnswered) * 100);

  return {
    attempts: sortedAttempts.length,
    averageScore,
    totalQuestionsAnswered,
    totalCorrect,
    mistakes: userMistakes.filter((mistake) => !mistake.mastered).length,
    dueReviews: userMistakes.filter((mistake) => !mistake.mastered && isDueToday(mistake.nextReviewAt))
      .length,
    masteredMistakes: userMistakes.filter((mistake) => mistake.mastered).length,
    lastAttempt: sortedAttempts[0] ?? null,
  };
}
