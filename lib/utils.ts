import { uid } from "./crypto";

export function slugify(input: string): string {
  const base = input
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u0652]/g, "") // التشكيل
    .replace(/[^\u0621-\u064Aa-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return base || uid("s");
}

export function formatDate(input: string): string {
  try {
    return new Date(input).toLocaleDateString("ar-EG", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return input;
  }
}

export function formatDateTime(input: string): string {
  try {
    return new Date(input).toLocaleString("ar-EG", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return input;
  }
}

export function relativeFromNow(input: string): string {
  const diffMs = new Date(input).getTime() - Date.now();
  const days = Math.round(diffMs / 86400000);
  if (days === 0) return "اليوم";
  if (days === 1) return "غدًا";
  if (days === -1) return "أمس";
  if (days > 1) return `بعد ${days} يوم`;
  return `منذ ${Math.abs(days)} يوم`;
}
