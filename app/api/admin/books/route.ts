import { NextResponse } from "next/server";
import { getCurrentUser, isAdminUser } from "@/lib/auth";
import { books, invalidateSubjectCache, nowIso, subjects } from "@/lib/db";
import { extractText } from "@/lib/extract";
import { uid } from "@/lib/crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 12 * 1024 * 1024;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  // غير الأدمن: 404 صامت حتى لا يُكشف وجود أي API خاص بالأدمن
  if (!isAdminUser(user)) {
    return NextResponse.json({ ok: false, error: "Not Found" }, { status: 404 });
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    const subjectId = String(form.get("subjectId") ?? "");
    const titleInput = String(form.get("title") ?? "").trim();

    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "لم يتم اختيار ملف" }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ ok: false, error: "الملف فارغ" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ ok: false, error: "الحجم الأقصى للملف ١٢ ميجابايت" }, { status: 400 });
    }

    const subject = (await subjects.all()).find((item) => item.id === subjectId);
    if (!subject) {
      return NextResponse.json({ ok: false, error: "اختر مادة صحيحة" }, { status: 400 });
    }

    const bookId = uid("book");
    const baseTitle = titleInput || file.name.replace(/\.[^.]+$/, "");

    // سجل مبدئي بحالة "قيد المعالجة" حتى تعرضه اللوحة أثناء الاستخراج
    await books.insert({
      id: bookId,
      subjectId: subject.id,
      title: baseTitle,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      text: "",
      charCount: 0,
      status: "processing",
      uploadedAt: nowIso(),
    });

    const extracted = await extractText(file);
    const text = extracted.text.slice(0, 400000);
    const failed = text.trim().length < 20;

    const updated = await books.update(bookId, {
      text,
      charCount: text.length,
      status: failed ? "failed" : "ready",
      error: failed
        ? extracted.error ?? "لم يُستخرج نص كافٍ من الملف (قد يكون صورة ممسوحة)"
        : extracted.error,
    });

    // كتاب جديد مرتبط بالمادة → امسح كاش المادة
    if (!failed) await invalidateSubjectCache(subject.id);

    return NextResponse.json({ ok: true, book: updated });
  } catch (error) {
    console.error("[admin/books]", error);
    return NextResponse.json({ ok: false, error: "تعذّر رفع الملف ومعالجته" }, { status: 500 });
  }
}
