"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { ArrowRight, Brush, Compass, CornerDownLeft, Loader2, ScanSearch, Search, Upload, User, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

interface Hit {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  imageUrl?: string;
  thumbnailUrl?: string;
}

interface Action {
  label: string;
  hint: string;
  href: string;
  icon: typeof Search;
  auth?: boolean;
}

const ACTIONS: Action[] = [
  { label: "Quick warm-up", hint: "10 × 30s, starts now", href: "/practice/session?plan=30x10", icon: Zap },
  { label: "Build a session", hint: "Rounds, timings, subjects", href: "/practice", icon: Brush },
  { label: "Browse the library", hint: "Folders, tags, shuffle", href: "/library", icon: Compass },
  { label: "Search by pose", hint: "Pose a mannequin, find matches", href: "/search/pose", icon: ScanSearch },
  { label: "Upload a drawing", hint: "Keep track of your progress", href: "/drawings/new", icon: Upload, auth: true },
  { label: "My drawings", hint: "Everything you uploaded", href: "/drawings", icon: User, auth: true },
];

/** ⌘K palette: jump anywhere, or search references and people as you type. */
export function SearchPalette({ open, onClose, signedIn }: { open: boolean; onClose: () => void; signedIn: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [refs, setRefs] = useState<Hit[]>([]);
  const [users, setUsers] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const [cursor, setCursor] = useState(0);

  const actions = useMemo(() => {
    const term = q.trim().toLowerCase();
    return ACTIONS.filter((a) => (signedIn || !a.auth) && (!term || `${a.label} ${a.hint}`.toLowerCase().includes(term)));
  }, [q, signedIn]);

  useEffect(() => {
    if (!open) return;
    setQ("");
    setRefs([]);
    setUsers([]);
    setCursor(0);
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(t);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Live results, debounced.
  useEffect(() => {
    const term = q.trim();
    if (!open || term.length < 2) {
      setRefs([]);
      setUsers([]);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      const get = (type: string, size: number) =>
        fetch(`/api/search?${new URLSearchParams({ q: term, type, pageSize: String(size) })}`, { signal: ctrl.signal })
          .then((r) => (r.ok ? r.json() : { items: [] }))
          .then((d: { items: Hit[] }) => d.items);
      Promise.all([get("REFERENCE", 8), get("USER", 3)])
        .then(([r, u]) => {
          setRefs(r);
          setUsers(u);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 220);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, open]);

  const go = (href: string) => {
    onClose();
    router.push(href as Route);
  };

  const fullSearch = () => go(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : "/search");

  // Arrow keys move through actions + users; Enter opens the selection or the full search.
  const listLen = actions.length + users.length;
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(listLen, c + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(0, c - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (cursor === 0 || listLen === 0) fullSearch();
      else if (cursor <= actions.length) go(actions[cursor - 1]!.href);
      else go(users[cursor - actions.length - 1]!.href);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center p-3 pt-[10vh]" role="dialog" aria-modal="true" aria-label="Search">
      <button type="button" aria-label="Close search" className="absolute inset-0 bg-foreground/30 backdrop-blur-sm" onClick={onClose} />
      <div className="dd-rise relative w-full max-w-xl overflow-hidden rounded-3xl border border-border bg-card shadow-lifted" onKeyDown={onKeyDown}>
        <div className="flex items-center gap-3 border-b border-border px-5">
          {loading ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /> : <Search className="h-5 w-5 text-muted-foreground" />}
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setCursor(0);
            }}
            autoFocus
            placeholder="Search poses, folders, artists… or jump to"
            className="h-16 flex-1 bg-transparent text-lg outline-none placeholder:text-muted-foreground"
            aria-label="Search"
          />
          <kbd className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground">Esc</kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {q.trim() ? (
            <button
              type="button"
              onClick={fullSearch}
              className={cn(
                "flex w-full items-center justify-between rounded-2xl px-3 py-3 text-left text-sm",
                cursor === 0 ? "bg-muted" : "hover:bg-muted",
              )}
            >
              <span>
                Search everything for <strong className="font-semibold">“{q.trim()}”</strong>
              </span>
              <CornerDownLeft className="h-4 w-4 text-muted-foreground" />
            </button>
          ) : null}

          {refs.length > 0 ? (
            <div className="px-2 pb-2 pt-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">References</p>
              <div className="dd-rail flex gap-2 overflow-x-auto">
                {refs.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => go(r.href)}
                    title={r.title}
                    className="group relative h-28 w-20 shrink-0 overflow-hidden rounded-xl bg-muted"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={r.thumbnailUrl ?? r.imageUrl}
                      alt={r.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {actions.length > 0 ? (
            <Group title={q.trim() ? "Jump to" : "Quick actions"}>
              {actions.map((a, i) => (
                <Row key={a.href} active={cursor === i + 1} onClick={() => go(a.href)} icon={<a.icon className="h-4 w-4" />} label={a.label} hint={a.hint} />
              ))}
            </Group>
          ) : null}

          {users.length > 0 ? (
            <Group title="People">
              {users.map((u, i) => (
                <Row
                  key={u.id}
                  active={cursor === actions.length + i + 1}
                  onClick={() => go(u.href)}
                  icon={<User className="h-4 w-4" />}
                  label={u.title}
                  hint={u.subtitle}
                />
              ))}
            </Group>
          ) : null}
        </div>
        <div className="flex items-center gap-4 border-t border-border px-5 py-2.5 text-[11px] text-muted-foreground">
          <span>↑↓ to move</span>
          <span>Enter to open</span>
          <span className="ml-auto">Ctrl K anywhere</span>
        </div>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-1 pt-3">
      <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
      <ul>{children}</ul>
    </div>
  );
}

function Row({ active, onClick, icon, label, hint }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; hint: string }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn("group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left", active ? "bg-muted" : "hover:bg-muted")}
      >
        <span className={cn("grid h-8 w-8 place-items-center rounded-full", active ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground")}>
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{label}</span>
          <span className="block truncate text-xs text-muted-foreground">{hint}</span>
        </span>
        <ArrowRight className={cn("h-4 w-4 text-muted-foreground transition-transform", active && "translate-x-0.5 text-foreground")} />
      </button>
    </li>
  );
}
