"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  Bot,
  FileBarChart2,
  LayoutGrid,
  Menu,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Wand2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { foundrApi } from "@/lib/api";
import type { ProjectResponse, ResearchRunStatus } from "@/lib/types";
import { BrandOrb, Navbar } from "./navbar";
import { ThemeToggle } from "./theme-toggle";

const DOCK_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
  { href: "/new", label: "New Venture", icon: Wand2 },
  { href: "/research", label: "Research Agents", icon: Bot },
  { href: "/ventures", label: "Ventures", icon: Activity },
  { href: "/reports", label: "Strategy Reports", icon: FileBarChart2 },
  { href: "/methodology", label: "Methodology", icon: ShieldCheck },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

function isNavActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/new") return pathname === "/new";
  if (href === "/research") return pathname === "/research" || pathname.startsWith("/research/");
  if (href === "/ventures") return pathname === "/ventures" || pathname.startsWith("/ventures/");
  if (href === "/reports") return pathname === "/reports" || pathname.startsWith("/reports/");
  if (href === "/methodology") return pathname === "/methodology";
  if (href === "/settings") return pathname === "/settings";
  return pathname === href;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingRuns, setPendingRuns] = useState<ResearchRunStatus[]>([]);
  const [quickProjects, setQuickProjects] = useState<ProjectResponse[]>([]);
  const [quickRuns, setQuickRuns] = useState<ResearchRunStatus[]>([]);

  // Fetch real pending-review count passively for the header notification bell (non-blocking).
  useEffect(() => {
    if (pathname === "/") return;
    let active = true;
    foundrApi
      .listRuns(20)
      .then((runs) => {
        if (!active) return;
        setQuickRuns(runs);
        setPendingRuns(runs.filter((r) => r.status === "awaiting_human_review"));
      })
      .catch(() => {
        // Leave badge quiet if backend is temporarily unreachable
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    if (!searchOpen) return;
    let active = true;
    Promise.all([foundrApi.listProjects(), foundrApi.listRuns(15)])
      .then(([projData, runData]) => {
        if (!active) return;
        setQuickProjects(projData);
        setQuickRuns(runData);
      })
      .catch(() => {
        // Safe silent fallback inside quick jump modal
      });
    return () => {
      active = false;
    };
  }, [searchOpen]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        if (pathname !== "/") {
          e.preventDefault();
          setSearchOpen((prev) => !prev);
          setAlertsOpen(false);
        }
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setAlertsOpen(false);
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pathname]);

  // Landing page uses the dedicated top bar cleanly over the cosmic canvas.
  if (pathname === "/") {
    return (
      <div className="min-h-screen flex flex-col text-foreground">
        <Navbar />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-border/80 bg-card/50 backdrop-blur-md text-muted-foreground">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-2">
              <span className="font-semibold tracking-wider text-foreground">FOUNDR</span>
              <span>· Build with evidence. Decide with confidence.</span>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <Link href="/dashboard" className="hover:text-foreground transition-colors">
                Workspace
              </Link>
              <Link href="/new" className="hover:text-foreground transition-colors">
                Start Research
              </Link>
              <Link href="/methodology" className="hover:text-foreground transition-colors">
                AI Disclosure &amp; Methodology
              </Link>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const matchedRuns = quickRuns
    .filter((r) => {
      if (!trimmedQuery) return true;
      return (
        (r.venture?.name || "").toLowerCase().includes(trimmedQuery) ||
        (r.venture?.industry || "").toLowerCase().includes(trimmedQuery) ||
        r.status.toLowerCase().includes(trimmedQuery)
      );
    })
    .slice(0, 5);
  const matchedProjects = quickProjects
    .filter((p) => {
      if (!trimmedQuery) return true;
      return (
        p.name.toLowerCase().includes(trimmedQuery) ||
        p.industry.toLowerCase().includes(trimmedQuery) ||
        p.geography.toLowerCase().includes(trimmedQuery)
      );
    })
    .slice(0, 4);

  return (
    <div className="min-h-screen p-1.5 sm:p-4 lg:p-6">
      <div className="cosmic-shell mx-auto flex min-h-[calc(100vh-0.75rem)] sm:min-h-[calc(100vh-2rem)] lg:min-h-[calc(100vh-3rem)] max-w-[1380px] flex-col rounded-[20px] sm:rounded-[26px] overflow-x-clip">
        {/* Top Cosmic Command Header */}
        <header className="sticky top-0 z-40 rounded-t-[20px] sm:rounded-t-[26px] border-b border-border/70 bg-background/75 dark:bg-[#0c0e18]/85 backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            {/* Left: Glowing Brand Orb + Wordmark */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen((prev) => !prev);
                  setAlertsOpen(false);
                }}
                aria-expanded={mobileOpen}
                aria-label="Toggle workspace navigation"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-secondary/70 text-foreground hover:border-primary/40 md:hidden"
              >
                {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>

              <Link
                href="/"
                title="FOUNDR Home"
                className="group flex items-center gap-2.5 rounded-xl py-1 pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-w-0"
              >
                <BrandOrb />
                <div className="hidden sm:block leading-none">
                  <span className="text-xs font-bold tracking-[0.14em] text-foreground">
                    FOUNDR
                  </span>
                  <span className="block text-[10px] font-medium text-muted-foreground mt-0.5">
                    Cosmic Intel
                  </span>
                </div>
              </Link>
            </div>

            {/* Center: Reference-Inspired Compact Icon Navigation Dock */}
            <nav
              aria-label="Workspace navigation"
              className="hidden md:flex items-center gap-1 rounded-2xl border border-border/80 bg-secondary/80 dark:bg-[#141625]/95 p-1 shadow-inner"
            >
              {DOCK_NAV.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-label={item.label}
                    aria-current={active ? "page" : undefined}
                    title={item.label}
                    className={`group relative inline-flex h-9 w-10 items-center justify-center rounded-xl transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      active
                        ? "bg-gradient-to-br from-violet-500 via-violet-600 to-purple-700 text-white shadow-[0_0_20px_rgba(139,92,246,0.45)] ring-1 ring-white/25"
                        : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span className="pointer-events-none absolute -bottom-8 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-0.5 text-[10px] font-medium text-popover-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </nav>

            {/* Right: Utility Pill Cluster (Search, Pending Approvals Bell, Theme Toggle, Profile/Settings Orb) */}
            <div className="relative flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="flex items-center gap-1 rounded-2xl border border-border/80 bg-secondary/75 dark:bg-[#141625]/95 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(true);
                    setAlertsOpen(false);
                  }}
                  aria-label="Quick search ventures and runs"
                  title="Quick search (Ctrl+K)"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setAlertsOpen((prev) => !prev)}
                  aria-label={`Founder approval notifications (${pendingRuns.length} pending)`}
                  title="Pending founder approvals"
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {pendingRuns.length > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-violet-500 ring-2 ring-background" />
                    </span>
                  )}
                </button>

                <ThemeToggle compact />

                <Link
                  href="/new"
                  aria-label="Start new research brief"
                  title="Start New Research"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-purple-700 text-white shadow-[0_0_16px_rgba(139,92,246,0.4)] ring-1 ring-white/20 transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              {/* Real Pending Founder Reviews Dropdown */}
              {alertsOpen && (
                <div
                  role="dialog"
                  aria-label="Pending founder approvals"
                  className="absolute right-0 top-13 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-popover p-3 shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <span className="text-xs font-semibold text-foreground">
                      Founder Approval Queue
                    </span>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-muted-foreground hover:text-foreground"
                      aria-label="Close notifications"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {pendingRuns.length === 0 ? (
                    <p className="py-5 text-center text-xs text-muted-foreground">
                      No research runs awaiting human approval.
                    </p>
                  ) : (
                    <ul className="mt-2 divide-y divide-border/70">
                      {pendingRuns.slice(0, 5).map((run) => (
                        <li key={run.id} className="py-2 first:pt-1 last:pb-1">
                          <Link
                            href={`/research/${run.id}/review`}
                            onClick={() => setAlertsOpen(false)}
                            className="flex items-center justify-between gap-2 rounded-lg p-1.5 hover:bg-accent/50 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground truncate">
                                <ShieldAlert className="h-3.5 w-3.5 text-primary shrink-0" />
                                <span className="truncate">
                                  {run.venture?.name || "Research Run"}
                                </span>
                              </div>
                              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                                Ready for founder verification
                              </p>
                            </div>
                            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary shrink-0">
                              Review
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Mobile Drawer Navigation */}
          {mobileOpen && (
            <div className="border-t border-border bg-popover/95 px-4 py-3 backdrop-blur-xl md:hidden">
              <nav className="grid gap-1" aria-label="Mobile workspace navigation">
                {DOCK_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = isNavActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? "bg-gradient-to-r from-violet-600/20 to-purple-600/10 text-foreground border border-primary/30"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${active ? "text-primary" : ""}`}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          )}
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">{children}</main>

        {/* Minimal Footer */}
        <footer className="border-t border-border/60 px-4 py-3.5 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="font-semibold tracking-wider text-foreground">FOUNDR</span>
            <span>· Evidence-grounded venture intelligence</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/methodology" className="hover:text-foreground transition-colors">
              AI Disclosure &amp; Methodology
            </Link>
            <Link href="/settings" className="hover:text-foreground transition-colors">
              Settings &amp; Health
            </Link>
          </div>
        </footer>
      </div>

      {/* Real-Data Quick Search Modal (Ctrl+K) */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-xs px-4 pt-20"
          role="dialog"
          aria-modal="true"
          aria-label="Quick search workspace"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="cosmic-card w-full max-w-lg overflow-hidden bg-popover shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
              <Search className="h-4 w-4 text-primary shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to venture, research run, or status…"
                className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="rounded-md px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground border border-border hover:text-foreground"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-3 space-y-4 text-xs">
              {matchedRuns.length > 0 && (
                <div>
                  <div className="px-2 pb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Research Runs
                  </div>
                  <div className="space-y-1">
                    {matchedRuns.map((run) => {
                      const target =
                        run.status === "awaiting_human_review"
                          ? `/research/${run.id}/review`
                          : run.status === "completed" && run.report_id
                            ? `/reports/${run.report_id}`
                            : `/research/${run.id}`;
                      return (
                        <button
                          key={run.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            router.push(target);
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left hover:bg-accent/60 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-foreground truncate">
                              {run.venture?.name || "Research Run"}
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate">
                              {run.venture?.industry || run.thread_id}
                            </div>
                          </div>
                          <span className="font-mono text-[10px] text-primary shrink-0">
                            {run.status.replace(/_/g, " ")}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {matchedProjects.length > 0 && (
                <div>
                  <div className="px-2 pb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Saved Ventures
                  </div>
                  <div className="space-y-1">
                    {matchedProjects.map((proj) => (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          router.push(`/new?projectId=${proj.id}`);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left hover:bg-accent/60 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-foreground truncate">{proj.name}</div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {proj.industry} · {proj.geography}
                          </div>
                        </div>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          New Run
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedRuns.length === 0 && matchedProjects.length === 0 && (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No matching ventures or research runs found.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
