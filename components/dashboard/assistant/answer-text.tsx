import { Fragment } from "react";

/** Bold is the only inline style the assistant is asked to use. */
function Inline({ text }: { text: string }) {
  return <>{text.split(/\*\*(.+?)\*\*/g).map((part, index) => (index % 2 ? <strong key={index} className="font-semibold">{part}</strong> : <Fragment key={index}>{part}</Fragment>))}</>;
}

const BULLET = /^\s*[-*•]\s+/;
const NUMBER = /^\s*(\d+)[.)]\s+/;
type Kind = "text" | "bullets" | "numbers";
export interface Block { kind: Kind; lines: string[]; start: number }

/** Splits an answer into paragraphs and lists. Everything stays text, so nothing in an answer can become a link or markup. */
export function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let open = false;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/^#+\s+/, "").trimEnd();
    if (!line.trim()) {
      open = false;
      continue;
    }
    const kind: Kind = BULLET.test(line) ? "bullets" : NUMBER.test(line) ? "numbers" : "text";
    const last = blocks.at(-1);
    const content = line.replace(kind === "bullets" ? BULLET : kind === "numbers" ? NUMBER : /^\s+/, "");
    // A list may have blank lines between its items; an indented line continues the item above it.
    if (last && kind !== "text" && last.kind === kind) last.lines.push(content);
    else if (last && open && kind === "text") last.lines[last.lines.length - 1] += ` ${content}`;
    else blocks.push({ kind, lines: [content], start: kind === "numbers" ? Number(NUMBER.exec(line)![1]) : 1 });
    open = true;
  }
  return blocks;
}

export function AnswerText({ text }: { text: string }) {
  return (
    <div className="space-y-4 text-[17px] leading-7">
      {toBlocks(text).map(({ kind, lines, start }, index) => {
        if (kind === "text") return <p key={index}><Inline text={lines[0]} /></p>;
        const List = kind === "bullets" ? "ul" : "ol";
        return (
          <List key={index} start={kind === "numbers" ? start : undefined} className={`space-y-2 pl-5 ${kind === "bullets" ? "list-disc" : "list-decimal"}`}>
            {lines.map((line, item) => <li key={item} className="pl-1"><Inline text={line} /></li>)}
          </List>
        );
      })}
    </div>
  );
}
