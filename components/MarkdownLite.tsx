import type { ReactNode } from "react";

/** عارض مبسط لصيغة ماركداون الفرعية المستخدمة في محتوى الدروس */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  parts.forEach((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith("**") && part.endsWith("**")) {
      nodes.push(<strong key={key}>{part.slice(2, -2)}</strong>);
    } else if (part.startsWith("`") && part.endsWith("`")) {
      nodes.push(<code key={key}>{part.slice(1, -1)}</code>);
    } else if (part.length > 0) {
      nodes.push(<span key={key}>{part}</span>);
    }
  });
  return nodes;
}

export default function MarkdownLite({ content }: { content: string }) {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let listBuffer: string[] = [];
  let codeBuffer: string[] = [];
  let inCode = false;

  const flushList = () => {
    if (listBuffer.length === 0) return;
    const items = [...listBuffer];
    listBuffer = [];
    blocks.push(
      <ul key={`ul-${blocks.length}`}>
        {items.map((item, index) => (
          <li key={`li-${blocks.length}-${index}`}>{renderInline(item, `li-${blocks.length}-${index}`)}</li>
        ))}
      </ul>,
    );
  };

  const flushCode = () => {
    if (codeBuffer.length === 0) return;
    const code = codeBuffer.join("\n");
    codeBuffer = [];
    blocks.push(
      <pre key={`pre-${blocks.length}`}>
        <code>{code}</code>
      </pre>,
    );
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, "");

    if (line.trim().startsWith("```")) {
      if (inCode) {
        inCode = false;
        flushCode();
      } else {
        flushList();
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeBuffer.push(rawLine);
      continue;
    }

    if (/^\s*[-*•]\s+/.test(line)) {
      flushList();
      listBuffer.push(line.replace(/^\s*[-*•]\s+/, ""));
      continue;
    }

    flushList();

    if (/^###\s+/.test(line)) {
      blocks.push(<h3 key={`h3-${blocks.length}`}>{renderInline(line.replace(/^###\s+/, ""), `h3-${blocks.length}`)}</h3>);
      continue;
    }
    if (/^##\s+/.test(line)) {
      blocks.push(<h2 key={`h2-${blocks.length}`}>{renderInline(line.replace(/^##\s+/, ""), `h2-${blocks.length}`)}</h2>);
      continue;
    }
    if (/^>\s?/.test(line)) {
      blocks.push(
        <blockquote key={`bq-${blocks.length}`}>
          {renderInline(line.replace(/^>\s?/, ""), `bq-${blocks.length}`)}
        </blockquote>,
      );
      continue;
    }
    if (line.trim() === "") {
      continue;
    }
    blocks.push(<p key={`p-${blocks.length}`}>{renderInline(line, `p-${blocks.length}`)}</p>);
  }

  flushList();
  flushCode();

  return <div className="lesson-content">{blocks}</div>;
}
