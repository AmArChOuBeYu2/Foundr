import { ExternalLink } from "lucide-react";
import type { SourceReference } from "@/lib/types";

function isSafeExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function SourceLinks({ sources }: { sources: SourceReference[] }) {
  const safeSources = sources.filter((src) => isSafeExternalUrl(src.url));

  if (safeSources.length === 0) {
    return (
      <p className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs italic text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
        No verified external URL linked to this item. Treat as an unconfirmed hypothesis.
      </p>
    );
  }

  return (
    <ul className="space-y-1.5" aria-label="Source references">
      {safeSources.map((src) => (
        <li
          key={src.url}
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/50 px-2.5 py-1.5 text-xs"
        >
          <a
            href={src.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline break-all"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{src.title || src.url}</span>
          </a>
          <span className="font-mono text-[11px] text-muted-foreground shrink-0">
            {src.published_date
              ? `Pub: ${src.published_date}`
              : `Retrieved: ${src.retrieved_at.slice(0, 10)}`}
          </span>
        </li>
      ))}
    </ul>
  );
}
