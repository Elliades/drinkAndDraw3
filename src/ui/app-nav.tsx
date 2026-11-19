"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Route } from "next";
import { Brush, Compass, Home, Moon, ScanSearch, Search, Shield, Sun, User } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { SearchPalette } from "./search-palette";

export interface NavUser {
  name: string | null;
  email: string | null;
  handle: string | null;
  image: string | null;
  role: "USER" | "ADMIN";
}

interface NavItem {
  href: Route;
  label: string;
  icon: typeof Home;
  match: (p: string) => boolean;
}

const startsWith = (prefix: string) => (p: string) => p === prefix || p.startsWith(`${prefix}/`);

export function AppNav({ user }: { user: NavUser | null }) {
  const pathname = usePathname() ?? "";
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // ⌘K / Ctrl+K opens the search palette from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The session player is full-screen: no navigation chrome.
  if (pathname.startsWith("/practice/session")) return null;

  const links: NavItem[] = [
    { href: "/practice", label: "Practice", icon: Brush, match: startsWith("/practice") },
    { href: "/library", label: "Library", icon: Compass, match: startsWith("/library") },
    { href: "/search/pose", label: "Pose search", icon: ScanSearch, match: startsWith("/search/pose") },
  ];
  if (user) links.push({ href: "/drawings", label: "Drawings", icon: Brush, match: startsWith("/drawings") });
  if (user?.role === "ADMIN") links.push({ href: "/admin", label: "Admin", icon: Shield, match: startsWith("/admin") });

  const meHref = (user ? (user.handle ? `/u/${user.handle}` : "/profile") : "/login") as Route;
  const meActive = user ? pathname.startsWith("/u/") || pathname === "/profile" : pathname === "/login";

  return (
    <>
      <header className="pointer-events-none sticky top-0 z-50 px-3 pt-3 md:px-6">
        <div
          className={cn(
            "pointer-events-auto mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-full border px-2 py-2 transition-all duration-500 md:px-3",
            scrolled ? "glass border-border shadow-soft" : "border-transparent bg-transparent",
          )}
        >
          <Link href="/" className="group flex shrink-0 items-center gap-2 pl-1" aria-label="drink&draw home">
            <Logo />
            <span className="font-serif text-[1.35rem] leading-none md:max-lg:hidden">
              drink<span className="italic text-primary">&amp;</span>draw
            </span>
          </Link>

          <nav className="hidden items-center gap-0.5 md:flex" aria-label="Main">
            {links.map((l) => {
              const active = l.match(pathname);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium transition-colors lg:px-3.5",
                    active
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden h-9 items-center gap-2 rounded-full border border-border bg-card/60 pl-3 pr-1.5 text-sm text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground xl:flex"
            >
              <Search className="h-4 w-4" />
              <span className="pr-6">Search…</span>
              <kbd className="rounded-full border border-border bg-background px-2 py-0.5 font-sans text-[10px]">Ctrl K</kbd>
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground xl:hidden"
            >
              <Search className="h-4 w-4" />
            </button>
            <ThemeButton />
            {user ? (
              <Link
                href={meHref}
                title={user.handle ? `@${user.handle}` : "Your profile"}
                className="hidden rounded-full p-0.5 ring-2 ring-transparent transition hover:ring-primary/40 md:block"
              >
                <Avatar user={user} />
              </Link>
            ) : (
              <Link
                href="/login"
                className="hidden rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background transition-transform hover:-translate-y-0.5 md:block"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>

      </header>

      {/* Mobile: thumb-reachable bottom tab bar with a central "draw" action. */}
      <nav className="fixed inset-x-3 bottom-3 z-50 md:hidden" aria-label="Main">
        <div className="glass mx-auto flex max-w-md items-center justify-around rounded-[28px] border border-border px-2 py-2 shadow-lifted">
          <TabLink href="/" label="Home" icon={Home} active={pathname === "/"} />
          <TabLink href="/library" label="Library" icon={Compass} active={startsWith("/library")(pathname)} />
          <Link
            href="/practice"
            aria-label="Practice"
            className="-mt-8 grid h-16 w-16 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_10px_30px_-6px_hsl(var(--primary))] ring-4 ring-background transition-transform active:scale-95"
          >
            <Brush className="h-6 w-6" />
          </Link>
          <TabLink href="/search/pose" label="Poses" icon={ScanSearch} active={startsWith("/search/pose")(pathname)} />
          <TabLink href={meHref} label={user ? "Me" : "Sign in"} icon={User} active={meActive} />
        </div>
      </nav>

      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} signedIn={!!user} />
    </>
  );
}

function TabLink({ href, label, icon: Icon, active }: { href: Route; label: string; icon: typeof Home; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex w-16 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[10px] font-medium transition-colors",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8} />
      {label}
    </Link>
  );
}

export function Avatar({ user, size = 32 }: { user: Pick<NavUser, "name" | "email" | "handle" | "image">; size?: number }) {
  const label = user.handle ?? user.name ?? user.email ?? "?";
  if (user.image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={user.image} alt="" width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="grid place-items-center rounded-full bg-primary font-serif text-primary-foreground"
      style={{ width: size, height: size, fontSize: size * 0.5 }}
      aria-hidden
    >
      {label.slice(0, 1).toUpperCase()}
    </span>
  );
}

function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {mounted ? dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" /> : <span className="h-4 w-4" />}
    </button>
  );
}

/** A tiny charcoal-stroke mark: a gesture line inside a circle. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-7 w-7 transition-transform duration-500 group-hover:rotate-[-12deg]", className)} aria-hidden>
      <circle cx="16" cy="16" r="15" fill="hsl(var(--foreground))" />
      <path d="M9 22c2-6 4.5-11 7-11s2 5 4 5 2.5-3 3-5" fill="none" stroke="hsl(var(--primary))" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
