"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export function ThemeToggle({
  compact = false,
  variant = "default",
}: {
  compact?: boolean;
  variant?: "default" | "landing";
}) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  function cycleTheme() {
    if (!mounted) return;
    if (theme === "system") {
      setTheme(resolvedTheme === "dark" ? "light" : "dark");
      return;
    }
    if (theme === "light") {
      setTheme("dark");
      return;
    }
    setTheme("light");
  }

  const label = !mounted
    ? "Theme"
    : theme === "system"
      ? `System (${resolvedTheme === "dark" ? "Cosmic" : "Light"})`
      : theme === "dark"
        ? "Cosmic Dark"
        : "Light";

  const Icon = !mounted
    ? Monitor
    : resolvedTheme === "dark"
      ? Moon
      : Sun;

  const baseClass =
    variant === "landing"
      ? "border-border bg-card/80 text-foreground hover:border-primary/40 hover:bg-accent/50"
      : "border-border bg-secondary/70 text-foreground hover:border-primary/40 hover:bg-accent/60";

  return (
    <button
      type="button"
      onClick={cycleTheme}
      aria-label={`Switch theme (current: ${label})`}
      title={`Theme: ${label} — click to switch`}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${baseClass} ${
        compact ? "h-9 w-9 px-0" : "h-9"
      }`}
    >
      <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      {!compact && <span className="truncate">{label}</span>}
    </button>
  );
}
