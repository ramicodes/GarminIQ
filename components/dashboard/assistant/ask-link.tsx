import { MessageCircle } from "lucide-react";
import Link from "next/link";

/** Opens the assistant with a question filled in. */
export function AskLink({ question, children }: { question: string; children: React.ReactNode }) {
  return (
    <Link href={`/dashboard/assistant?${new URLSearchParams({ q: question })}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface/85 px-5 py-2 text-[15px] font-semibold transition-colors hover:bg-primary-soft">
      <MessageCircle size={17} aria-hidden="true" /> {children}
    </Link>
  );
}
