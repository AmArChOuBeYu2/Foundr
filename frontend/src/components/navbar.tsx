"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { ThemeToggle } from "./theme-toggle";

const LANDING_NAV = [
  { href: "/dashboard", label: "Workspace" },
  { href: "/methodology", label: "Methodology" },
];

export function BrandMark({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M4 6.5L12 3L20 6.5V12.5C20 17.2 16.5 20.3 12 21.5C7.5 20.3 4 17.2 4 12.5V6.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 11.8L11 14.3L15.8 9.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandOrb({ size = "md" }: { size?: "sm" | "md" }) {
  const dim = size === "sm" ? "h-8 w-8" : "h-9 w-9";
  const iconDim = size === "sm" ? "h-4 w-4" : "h-4.5 w-4.5";
  return (
    <span
      className={`inline-flex ${dim} shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-400 via-violet-600 to-purple-800 text-white shadow-[0_0_22px_rgba(139,92,246,0.48)] ring-1 ring-white/20`}
    >
      <BrandMark className={iconDim} />
    </span>
  );
}

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-xl px-1 py-0.5 text-sm font-semibold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandOrb size="sm" />
          <span className="font-bold tracking-[0.1em] text-foreground">FOUNDR</span>
          <span className="hidden border-l border-border pl-2.5 text-xs font-normal text-muted-foreground sm:inline">
            Cosmic Venture Intelligence
          </span>
        </Link>

        <nav className="hidden items-center gap-1.5 md:flex" aria-label="Landing navigation">
          {LANDING_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-xl px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {item.label}
            </Link>
          ))}
          <div className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
          <ThemeToggle variant="landing" />
          <Link
            href="/new"
            className="cosmic-btn-primary ml-1 inline-flex h-9 items-center rounded-xl px-4 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Start Research
          </Link>
        </nav>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle compact variant="landing" />
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-foreground hover:bg-muted"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-border bg-card/95 backdrop-blur-xl px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile landing navigation">
            {LANDING_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/new"
              onClick={() => setMobileOpen(false)}
              className="cosmic-btn-primary mt-1 rounded-xl px-3 py-2.5 text-center text-sm font-semibold"
            >
              Start Research
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
