import { ExternalLink, Globe } from "lucide-react";
import type { SourceReference } from "@/lib/types";

function parseSafeHostname(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function SourceLinks({ sources }: { sources: SourceReference[] }) {
  const safeSources = sources
    .map((src) => ({ src, host: parseSafeHostname(src.url) }))
    .filter((entry): entry is { src: SourceReference; host: string } => entry.host !== null);

  if (safeSources.length === 0) {
    return (
      <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-300">
        No retrieved web URL verifies this claim. Treat as an unconfirmed hypothesis.
      </div>
    );
  }

  return (
    <ul
      className="divide-y divide-border/70 rounded-xl border border-border bg-secondary/45"
      aria-label="Source references"
    >
      {safeSources.map(({ src, host }) => (
        <li
          key={src.url}
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
        >
          <a
            href={src.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-2 font-medium text-foreground hover:text-primary transition-colors min-w-0 max-w-full"
          >
            <Globe
              className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary"
              aria-hidden="true"
            />
            <span className="truncate max-w-[300px] sm:max-w-[440px]">
              {src.title || src.url}
            </span>
            <ExternalLink
              className="h-3 w-3 shrink-0 text-muted-foreground opacity-70 group-hover:opacity-100 group-hover:text-primary"
              aria-hidden="true"
            />
          </a>
          <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground shrink-0">
            <span className="rounded-full bg-background/80 px-2 py-0.5 border border-border/80">
              {host}
            </span>
            <span>
              {src.published_date ? src.published_date : src.retrieved_at.slice(0, 10)}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
