import type { TrackId } from "./types";

export type TrackInfo = {
  id: TrackId;
  name: string;
  short: string;
  emoji: string;
  description: string;
  subjectNames: string[];
};

export const TRACKS: TrackInfo[] = [
  {
    id: "medicine",
    name: "الطب وعلوم الحياة",
    short: "الطب",
    emoji: "🩺",
    description: "مسار لمن يحلم بالطب والصيدلة والعلوم الصحية.",
    subjectNames: ["الفيزياء", "الرياضيات"],
  },
  {
    id: "engineering",
    name: "الهندسة وعلوم الحاسب",
    short: "الهندسة",
    emoji: "⚙️",
    description: "لمن يحب البناء والتحليل والتقنية والبرمجة.",
    subjectNames: ["الكيمياء", "البرمجة والذكاء الاصطناعي"],
  },
  {
    id: "business",
    name: "الأعمال",
    short: "الأعمال",
    emoji: "💼",
    description: "لمن يهتم بالاقتصاد والإدارة وريادة الأعمال.",
    subjectNames: ["المحاسبة", "إدارة الأعمال"],
  },
  {
    id: "arts",
    name: "الآداب والفنون",
    short: "الآداب",
    emoji: "🎭",
    description: "لمن يميل للغات والإنسان والفنون والعلوم الإنسانية.",
    subjectNames: ["علم النفس", "اللغة الأجنبية الثانية"],
  },
];

export const TRACK_LABELS: Record<string, string> = Object.fromEntries(
  TRACKS.map((track) => [track.id, track.name]),
);

export function trackInfo(id: string): TrackInfo | undefined {
  return TRACKS.find((track) => track.id === id);
}
