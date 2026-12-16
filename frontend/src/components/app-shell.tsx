"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Briefcase,
  FileBarChart2,
  FlaskConical,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Navbar } from "./navbar";
import { ThemeToggle } from "./theme-toggle";

const PRIMARY_NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/ventures", label: "My Ventures", icon: Briefcase },
  { href: "/research", label: "Research", icon: FlaskConical },
  { href: "/reports", label: "Reports", icon: FileBarChart2 },
];

const SECONDARY_NAV = [{ href: "/settings", label: "Settings", icon: Settings }];

function isNavActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/ventures") return pathname === "/ventures" || pathname.startsWith("/ventures/");
  if (href === "/research") {
    return pathname === "/research" || pathname.startsWith("/research/") || pathname === "/new";
  }
  if (href === "/reports") return pathname === "/reports" || pathname.startsWith("/reports/");
  if (href === "/settings") return pathname === "/settings" || pathname === "/methodology";
  return pathname === href;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("foundr_sidebar_collapsed");
      if (stored === "true") {
        const id = requestAnimationFrame(() => setCollapsed(true));
        return () => cancelAnimationFrame(id);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("foundr_sidebar_collapsed", String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  }

  // Landing page uses a focused editorial top bar without the workspace sidebar.
  if (pathname === "/") {
    return (
      <div className="min-h-screen flex flex-col bg-background text-foreground">
        <Navbar />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-border bg-card text-muted-foreground">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <span className="font-semibold text-foreground">FOUNDR</span> — Build with evidence.
              Decide with confidence.
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/dashboard" className="hover:text-foreground transition-colors">
                Workspace
              </Link>
              <Link href="/new" className="hover:text-foreground transition-colors">
                Start Research
              </Link>
              <Link href="/methodology" className="hover:text-foreground transition-colors">
                AI Disclosure & Methodology
              </Link>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background text-foreground">
      {/* Desktop collapsible sidebar */}
      <aside
        aria-label="Workspace sidebar"
        className={`hidden lg:flex lg:flex-col lg:shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-150 ${
          collapsed ? "lg:w-[68px]" : "lg:w-60"
        }`}
      >
        <div className="sticky top-0 flex h-screen flex-col justify-between p-3">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 px-1">
              <Link
                href="/"
                className="flex items-center gap-2.5 rounded-md px-1 py-1 text-sm font-semibold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-w-0"
                title="FOUNDR Overview"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-primary/30 bg-primary/10 text-primary">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                {!collapsed && <span className="font-bold tracking-wider truncate">FOUNDR</span>}
              </Link>

              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
            </div>

            <Link
              href="/new"
              className={`flex items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                collapsed ? "px-0" : ""
              }`}
              title="New Research"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span>New Research</span>}
            </Link>

            <nav className="space-y-1" aria-label="Primary navigation">
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      active
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    } ${collapsed ? "justify-center px-0" : ""}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 border-t border-sidebar-border pt-3">
            <nav className="space-y-1" aria-label="Secondary navigation">
              {SECONDARY_NAV.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      active
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    } ${collapsed ? "justify-center px-0" : ""}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </nav>

            <div className={`flex ${collapsed ? "justify-center" : "px-1"}`}>
              <ThemeToggle compact={collapsed} />
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile top bar + slide-down navigation drawer */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85 lg:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label="Toggle navigation drawer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-foreground hover:bg-muted transition-colors"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <Link href="/" className="flex items-center gap-2 font-bold text-sm tracking-wider">
              <ShieldCheck className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              <span>FOUNDR</span>
            </Link>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle compact />
            <Link
              href="/new"
              className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New</span>
            </Link>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-t border-border bg-card px-4 py-3">
            <nav className="grid gap-1" aria-label="Mobile workspace navigation">
              {[...PRIMARY_NAV, ...SECONDARY_NAV].map((item) => {
                const Icon = item.icon;
                const active = isNavActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium ${
                      active
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        )}
      </header>

      {/* Main workspace content */}
      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}
