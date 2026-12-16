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
      ? `System (${resolvedTheme === "dark" ? "Dark" : "Light"})`
      : theme === "dark"
        ? "Dark"
        : "Light";

  const Icon = !mounted
    ? Monitor
    : resolvedTheme === "dark"
      ? Moon
      : Sun;

  const baseClass =
    variant === "landing"
      ? "border-border/80 bg-card/80 text-foreground hover:bg-muted"
      : "border-sidebar-border bg-card/60 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";

  return (
    <button
      type="button"
      onClick={cycleTheme}
      aria-label={`Switch theme (current: ${label})`}
      title={`Theme: ${label} — click to switch`}
      className={`inline-flex items-center justify-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${baseClass} ${
        compact ? "h-8 w-8 px-0" : "h-8"
      }`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {!compact && <span className="truncate">{label}</span>}
    </button>
  );
}
