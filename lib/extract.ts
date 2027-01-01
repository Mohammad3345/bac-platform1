/**
 * استخراج النص من الملفات المرفوعة: PDF / DOCX / TXT
 */
import zlib from "node:zlib";

export type ExtractResult = {
  text: string;
  kind: "pdf" | "docx" | "txt" | "unknown";
  error?: string;
};

export function normalizeText(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function detectKind(fileName: string, mimeType: string): ExtractResult["kind"] {
  const name = fileName.toLowerCase();
  if (mimeType.includes("pdf") || name.endsWith(".pdf")) return "pdf";
  if (
    mimeType.includes("wordprocessingml") ||
    mimeType === "application/msword" ||
    name.endsWith(".docx") ||
    name.endsWith(".doc")
  ) {
    return "docx";
  }
  if (
    mimeType.startsWith("text/") ||
    name.endsWith(".txt") ||
    name.endsWith(".md") ||
    name.endsWith(".csv")
  ) {
    return "txt";
  }
  return "unknown";
}

async function extractPdf(buffer: Buffer): Promise<string> {
  try {
    // الاستيراد المباشر للملف الداخلي لتجنّب كتلة الـ debug في حزمة pdf-parse
    const mod = await import("pdf-parse/lib/pdf-parse.js");
    const parser = (mod as unknown as { default: (data: Buffer) => Promise<{ text: string }> })
      .default;
    const result = await parser(buffer);
    return result.text ?? "";
  } catch (error) {
    console.error("[extract] فشل استخراج PDF:", error);
    // محاولة احتياطية بسيطة: قراءة النص الظاهر داخل ملفات PDF غير المضغوطة
    return naivePdf(buffer);
  }
}

/**
 * استخراج احتياطي من تدفقات PDF (يدعم الضغط FlateDecode)
 * يُستخدم فقط إذا فشلت المكتبة الأساسية في القراءة.
 */
function naivePdf(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const chunks: string[] = [];
  const streamRe = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  let streams = 0;

  while ((match = streamRe.exec(raw)) !== null && streams < 60) {
    const start = match.index + match[0].length;
    const end = raw.indexOf("endstream", start);
    if (end <= start) continue;
    streams += 1;
    const slice = buffer.subarray(start, end);

    let decoded = "";
    try {
      decoded = zlib.inflateSync(slice).toString("latin1");
    } catch {
      decoded = slice.toString("latin1");
    }
    const text = extractPdfOperators(decoded);
    if (text.trim()) chunks.push(text);
    streamRe.lastIndex = end;
  }

  if (chunks.length === 0) {
    // ملف غير مضغوط أو بلا تدفقات: نحاول التقاط النصوص مباشرة
    const text = extractPdfOperators(raw);
    if (text.trim()) chunks.push(text);
  }

  return chunks.join("\n").slice(0, 400000);
}

function extractPdfOperators(content: string): string {
  const out: string[] = [];
  const hexRe = /<([0-9A-Fa-f\s]{4,})>/g;
  let hexMatch: RegExpExecArray | null;
  while ((hexMatch = hexRe.exec(content)) !== null) {
    const hex = hexMatch[1].replace(/\s+/g, "");
    if (hex.length % 2 !== 0) continue;
    let decoded = "";
    for (let i = 0; i < hex.length; i += 2) {
      const code = parseInt(hex.slice(i, i + 2), 16);
      if (code >= 32 || code === 10) decoded += String.fromCharCode(code);
    }
    if (decoded.trim()) out.push(decoded);
  }

  const literalRe = /\((?:\\.|[^\\()])*\)/g;
  const literals = content.match(literalRe) ?? [];
  for (const literal of literals) {
    const inner = literal.slice(1, -1);
    if (!inner.trim()) continue;
    out.push(
      inner
        .replace(/\\([nrt])/g, (_m, code: string) =>
          code === "n" ? "\n" : code === "r" ? "" : "\t",
        )
        .replace(/\\([()\\])/g, "$1"),
    );
  }

  return out.join(" ").replace(/\s{2,}/g, " ");
}

async function extractDocx(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  return result.value ?? "";
}

export async function extractText(file: File): Promise<ExtractResult> {
  const kind = detectKind(file.name, file.type);
  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    if (kind === "txt") {
      const text = normalizeText(buffer.toString("utf8"));
      return { text, kind };
    }
    if (kind === "docx") {
      const text = normalizeText(await extractDocx(buffer));
      return {
        text,
        kind,
        error: text.length === 0 ? "لم يُعثر على نص داخل ملف Word" : undefined,
      };
    }
    if (kind === "pdf") {
      const text = normalizeText(await extractPdf(buffer));
      return {
        text,
        kind,
        error: text.length === 0 ? "الملف PDF قد يكون صورة ممسوحة، لم يُستخرج نص" : undefined,
      };
    }
    // محاولة أخيرة: قراءة كملف نصي
    const text = normalizeText(buffer.toString("utf8"));
    return { text, kind: "unknown", error: "نوع الملف غير مدعوم، حاول PDF أو DOCX أو TXT" };
  } catch (error) {
    return {
      text: "",
      kind,
      error: `تعذّر استخراج النص: ${error instanceof Error ? error.message : "خطأ غير معروف"}`,
    };
  }
}
