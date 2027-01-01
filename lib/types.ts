export type Role = "student" | "admin";

export type TrackId = "medicine" | "engineering" | "business" | "arts";

export type User = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  track: TrackId;
  createdAt: string;
  lastLoginAt?: string;
};

export type SubjectCategory = "core" | "track" | "general";

export type Subject = {
  id: string;
  slug: string;
  name: string;
  category: SubjectCategory;
  /** المسارات التي تظهر لها المادة — فارغة = متاحة للجميع */
  tracks: TrackId[];
  description: string;
  emoji: string;
  color: string;
  order: number;
  createdAt?: string;
};

export type Lesson = {
  id: string;
  subjectId: string;
  slug: string;
  title: string;
  content: string;
  order: number;
  createdAt: string;
  updatedAt: string;
};

export type QuestionType = "mcq" | "essay";

export type Question = {
  id: string;
  subjectId: string;
  lessonId: string | null;
  type: QuestionType;
  prompt: string;
  options: string[];
  correctIndex: number | null;
  explanation: string;
  concept: string;
  difficulty: "easy" | "medium" | "hard";
  createdBy?: "seed" | "admin" | "ai";
  createdAt?: string;
};

export type BookStatus = "processing" | "ready" | "failed";

export type Book = {
  id: string;
  subjectId: string;
  title: string;
  fileName: string;
  mimeType: string;
  size: number;
  text: string;
  charCount: number;
  status: BookStatus;
  error?: string;
  uploadedAt: string;
};

export type AttemptQuestion = {
  questionId: string | null;
  prompt: string;
  options: string[];
  correctIndex: number | null;
  chosenIndex: number | null;
  isCorrect: boolean;
  explanation: string;
  concept: string;
  type: QuestionType;
  essayAnswer?: string;
};

export type Attempt = {
  id: string;
  userId: string;
  subjectId: string;
  lessonId: string | null;
  mode: "quick" | "ai-exam" | "lesson";
  questions: AttemptQuestion[];
  score: number;
  total: number;
  createdAt: string;
};

export type Mistake = {
  id: string;
  userId: string;
  questionId: string;
  subjectId: string;
  concept: string;
  prompt: string;
  explanation: string;
  correctIndex: number | null;
  options: string[];
  wrongCount: number;
  createdAt: string;
  lastWrongAt: string;
  reviewStage: number;
  nextReviewAt: string;
  mastered: boolean;
};

export type AiCacheRow = {
  id: string;
  cacheKey: string;
  promptHash: string;
  responseText: string;
  model: string;
  subjectId: string | null;
  lessonId: string | null;
  createdAt: string;
  expiresAt: string;
  hitCount: number;
};

export type AiLog = {
  id: string;
  userId: string | null;
  kind: "chat" | "summary" | "exam";
  cached: boolean;
  model: string;
  subjectId: string | null;
  createdAt: string;
};

export type CollectionName =
  | "users"
  | "subjects"
  | "lessons"
  | "questions"
  | "books"
  | "attempts"
  | "mistakes"
  | "ai_cache"
  | "ai_logs";
