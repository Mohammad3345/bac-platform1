import SubmitButton from "@/components/SubmitButton";
import UploadBookForm from "@/components/admin/UploadBookForm";
import { deleteBookAction } from "../actions";
import { books, subjects } from "@/lib/db";
import { formatDateTime } from "@/lib/utils";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const STATUS_META: Record<string, { label: string; className: string }> = {
  ready: { label: "✅ تمت المعالجة", className: "bg-emerald-50 text-emerald-700" },
  processing: { label: "⏳ قيد المعالجة", className: "bg-amber-50 text-amber-700" },
  failed: { label: "⚠️ فشل الاستخراج", className: "bg-rose-50 text-rose-700" },
};

export default async function AdminBooksPage() {
  // حماية من قاعدة البيانات قبل أي قراءة بيانات
  await requireAdmin();
  const [allBooks, allSubjects] = await Promise.all([books.all(), subjects.all()]);
  const sortedSubjects = [...allSubjects].sort((a, b) => a.order - b.order);
  const subjectName = new Map(allSubjects.map((subject) => [subject.id, subject.name]));
  const sortedBooks = [...allBooks].sort((a, b) => (a.uploadedAt < b.uploadedAt ? 1 : -1));

  const ready = sortedBooks.filter((book) => book.status === "ready").length;
  const failed = sortedBooks.filter((book) => book.status === "failed").length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">إدارة الكتب</h1>
          <p className="mt-1 text-sm text-slate-500">
            {sortedBooks.length} كتابًا · {ready} جاهز · {failed} فشل استخراجه. النص المستخرج يُستخدم
            كسياق للأسئلة والمساعد الذكي.
          </p>
        </div>
      </header>

      <section className="card card-pad">
        <h2 className="section-title">📎 رفع كتاب جديد</h2>
        <p className="mt-1 text-xs text-slate-500">
          يُستخرج النص تلقائيًا (PDF / DOCX / TXT)، ويُحفظ مرتبطًا بالمادة، وتُعرض حالة المعالجة لكل ملف.
        </p>
        <UploadBookForm
          subjects={sortedSubjects.map((subject) => ({
            id: subject.id,
            name: subject.name,
            emoji: subject.emoji,
          }))}
        />
      </section>

      <section className="space-y-3">
        <h2 className="section-title">الكتب المرفوعة</h2>
        {sortedBooks.length === 0 ? (
          <div className="card card-pad text-sm text-slate-500">
            لا توجد كتب بعد. ارفع أول كتاب من النموذج أعلاه.
          </div>
        ) : (
          sortedBooks.map((book) => {
            const meta = STATUS_META[book.status] ?? STATUS_META.processing;
            return (
              <div key={book.id} className="card card-pad">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">{book.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500" dir="ltr">
                      {book.fileName} · {(book.size / 1024).toFixed(1)} KB · {book.mimeType}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="chip bg-brand-50 text-brand-700">
                        {subjectName.get(book.subjectId) ?? "مادة"}
                      </span>
                      <span className={`chip ${meta.className}`}>{meta.label}</span>
                      <span className="chip bg-slate-100 text-slate-600">
                        {book.charCount.toLocaleString("ar-EG")} حرفًا
                      </span>
                      <span className="text-[11px] text-slate-400">{formatDateTime(book.uploadedAt)}</span>
                    </div>
                  </div>
                  <form action={deleteBookAction}>
                    <input type="hidden" name="id" value={book.id} />
                    <SubmitButton
                      className="btn-danger !py-1.5 text-xs"
                      confirmText={`حذف كتاب «${book.title}»؟ سيُمسح كاش المادة المرتبطة.`}
                    >
                      حذف
                    </SubmitButton>
                  </form>
                </div>

                {book.error && (
                  <p className="mt-2 rounded-lg bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700">
                    {book.error}
                  </p>
                )}

                {book.text.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[11px] font-bold text-brand-700">
                      معاينة النص المستخرج
                    </summary>
                    <p className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-[11px] leading-6 text-slate-600">
                      {book.text.slice(0, 1200)}
                      {book.text.length > 1200 ? "…" : ""}
                    </p>
                  </details>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
