"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  FolderOpen,
  Grid3x3,
  LayoutGrid,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  ScanSearch,
  Search,
  Shuffle,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { TagFacet } from "@/services/references";
import { FolderTree } from "./FolderTree";
import { buildFolderTree, findFolderNode, type FolderRow } from "./folder-tree";
import { GRID_DENSITIES, useGridDensity, useLocalPreference, type GridDensity } from "./useLocalPreference";

const nf = new Intl.NumberFormat("en-US");

export type LibrarySort = "recent" | "random" | "new";

export interface LibraryState {
  folder?: string;
  tags: string[];
  q?: string;
  sort: LibrarySort;
  seed?: string;
}

export function libraryHref(state: LibraryState): string {
  const sp = new URLSearchParams();
  if (state.folder) sp.set("folder", state.folder);
  if (state.q) sp.set("q", state.q);
  for (const t of state.tags) sp.append("tag", t);
  if (state.sort !== "recent") {
    sp.set("sort", state.sort);
    if (state.seed) sp.set("seed", state.seed);
  }
  const qs = sp.toString();
  return qs ? `/library?${qs}` : "/library";
}

function tagLabel(name: string) {
  return name.startsWith("pose:") ? name.slice(5).replace(/-/g, " ") : name;
}

interface LibraryExplorerProps {
  state: LibraryState;
  folders: FolderRow[];
  facets: TagFacet[];
  total: number;
  /** Extra context line (e.g. how "New" is computed). */
  note?: string;
  children: ReactNode;
}

export function LibraryExplorer({ state, folders, facets, total, note, children }: LibraryExplorerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [panel, setPanel] = useLocalPreference("library.folders", ["open", "closed"] as const, "closed");
  const [mobilePanel, setMobilePanel] = useState(false);
  const [density, setDensity] = useGridDensity();

  const tree = useMemo(() => buildFolderTree(folders), [folders]);
  const totalCount = useMemo(() => folders.reduce((s, f) => s + f.count, 0), [folders]);
  const current = state.folder ? findFolderNode(tree, state.folder) : undefined;
  const subfolders = state.folder ? (current?.children ?? []) : tree;
  const crumbs = state.folder ? state.folder.split("/") : [];
  const title = crumbs.length > 0 ? crumbs[crumbs.length - 1]! : "Reference library";

  const go = useCallback(
    (patch: Partial<LibraryState>, opts: { replace?: boolean } = {}) => {
      const next: LibraryState = { ...state, ...patch };
      const href = libraryHref(next);
      startTransition(() => {
        if (opts.replace) router.replace(href, { scroll: false });
        else router.push(href);
      });
    },
    [state, router],
  );

  const hrefForFolder = useCallback(
    (folder: string | undefined) => libraryHref({ ...state, folder }),
    [state],
  );

  // Close the mobile drawer whenever the route changes.
  useEffect(() => setMobilePanel(false), [pathname, state.folder]);

  const hasFilters = !!state.folder || state.tags.length > 0 || !!state.q;

  return (
    <div className="page pt-4 md:pt-8 lg:flex lg:gap-8">
      {/* Desktop folder panel */}
      {panel === "open" ? (
        <aside className="dd-rise sticky top-[5.25rem] hidden h-[calc(100vh-6.5rem)] w-72 shrink-0 overflow-hidden rounded-3xl border border-border bg-card p-2 shadow-soft lg:block">
          <FolderTree
            key={state.folder ?? ""}
            tree={tree}
            totalCount={totalCount}
            currentFolder={state.folder}
            hrefForFolder={hrefForFolder}
          />
        </aside>
      ) : null}

      {/* Mobile folder drawer */}
      {mobilePanel ? (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Folders">
          <button
            type="button"
            aria-label="Close folders"
            className="absolute inset-0 bg-foreground/30 backdrop-blur-sm"
            onClick={() => setMobilePanel(false)}
          />
          <div className="dd-rise absolute inset-y-2 left-2 flex w-[min(20rem,85vw)] flex-col rounded-3xl border border-border bg-card p-3 shadow-lifted">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-serif text-2xl">Folders</span>
              <button
                type="button"
                aria-label="Close folders"
                onClick={() => setMobilePanel(false)}
                className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <FolderTree
                tree={tree}
                totalCount={totalCount}
                currentFolder={state.folder}
                hrefForFolder={hrefForFolder}
                onNavigate={() => setMobilePanel(false)}
              />
            </div>
          </div>
        </div>
      ) : null}

      <div className="min-w-0 flex-1">
        {/* Title */}
        <header className="dd-rise mb-5">
          <nav aria-label="Folder path" className="mb-2 flex min-w-0 flex-wrap items-center gap-0.5 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            <Link href={hrefForFolder(undefined)} className="hover:text-foreground">
              Library
            </Link>
            {crumbs.slice(0, -1).map((c, i) => (
              <span key={i} className="flex min-w-0 items-center gap-0.5">
                <ChevronRight className="h-3 w-3 shrink-0" />
                <Link
                  href={hrefForFolder(crumbs.slice(0, i + 1).join("/"))}
                  className="max-w-[16rem] truncate hover:text-foreground"
                >
                  {c}
                </Link>
              </span>
            ))}
          </nav>
          <h1 className="truncate pb-1 font-serif text-4xl leading-[1.05] sm:text-5xl md:text-6xl" title={title}>
            {title}
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <span>
              <span className="font-medium tabular-nums text-foreground">{nf.format(total)}</span> image
              {total === 1 ? "" : "s"}
              {state.q ? <> matching “{state.q}”</> : null}
              {note ? <> · {note}</> : null}
            </span>
            {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-label="Updating" /> : null}
          </p>
        </header>

        {/* Sticky toolbar */}
        <div className="glass sticky top-[4.75rem] z-30 mb-5 space-y-2 rounded-3xl border border-border px-2.5 py-2.5 shadow-soft">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPanel(panel === "open" ? "closed" : "open")}
              className={cn(
                "hidden h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors lg:inline-flex",
                panel === "open"
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card hover:border-foreground/50",
              )}
              aria-pressed={panel === "open"}
            >
              {panel === "open" ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
              Folders
            </button>
            <button
              type="button"
              onClick={() => setMobilePanel(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-sm font-medium hover:border-foreground/50 lg:hidden"
            >
              <FolderOpen className="h-4 w-4" />
              Folders
            </button>

            <LibrarySearch
              initial={state.q ?? ""}
              onSearch={(q) => go({ q: q || undefined }, { replace: true })}
            />

            <div className="ml-auto flex items-center gap-2">
              <Segmented
                label="Sort"
                value={state.sort}
                options={[
                  { value: "recent", label: "Recent", icon: Clock },
                  { value: "random", label: state.sort === "random" ? "Shuffle" : "Random", icon: Shuffle },
                  { value: "new", label: "New", icon: Sparkles },
                ]}
                onChange={(sort) => go({ sort, seed: undefined })}
                // Clicking "Random" again reshuffles.
                allowReselect={["random"]}
              />
              <Segmented
                label="Thumbnail size"
                iconOnly
                value={density}
                options={GRID_DENSITIES.map((d) => ({ value: d, label: DENSITY_LABEL[d], icon: DENSITY_ICON[d] }))}
                onChange={setDensity}
                className="hidden sm:flex"
              />
            </div>
          </div>

          <TagBar
            selected={state.tags}
            // A tag carried by every result would not narrow anything down.
            facets={facets.filter((f) => f.count < total)}
            onToggle={(tag) =>
              go({ tags: state.tags.includes(tag) ? state.tags.filter((t) => t !== tag) : [...state.tags, tag] })
            }
            onClear={hasFilters ? () => go({ folder: undefined, tags: [], q: undefined }) : undefined}
          />
        </div>

        {subfolders.length > 0 ? (
          <SubfolderStrip nodes={subfolders} hrefForFolder={hrefForFolder} key={state.folder ?? ""} />
        ) : null}

        <div className={cn("transition-opacity duration-200", pending && "pointer-events-none opacity-50")}>
          {children}
        </div>
      </div>
    </div>
  );
}

const DENSITY_LABEL: Record<GridDensity, string> = { compact: "Small", cozy: "Medium", large: "Large" };
const DENSITY_ICON: Record<GridDensity, typeof Square> = { compact: Grid3x3, cozy: LayoutGrid, large: Square };

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  iconOnly,
  allowReselect = [],
  className,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon: typeof Square }[];
  onChange: (v: T) => void;
  iconOnly?: boolean;
  allowReselect?: T[];
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex h-9 items-center rounded-full border border-border bg-card p-0.5", className)}>
      {options.map((o) => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.label}
            aria-label={o.label}
            onClick={() => {
              if (!active || allowReselect.includes(o.value)) onChange(o.value);
            }}
            className={cn(
              "flex h-full items-center gap-1.5 rounded-full text-xs font-medium transition-colors",
              iconOnly ? "w-8 justify-center" : "px-3",
              active ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {iconOnly ? null : <span className="hidden md:inline">{o.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

function LibrarySearch({ initial, onSearch }: { initial: string; onSearch: (q: string) => void }) {
  const [value, setValue] = useState(initial);
  const inputRef = useRef<HTMLInputElement>(null);
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;

  // Follow URL changes made elsewhere (Reset, back button) unless the user is typing.
  useEffect(() => {
    if (document.activeElement !== inputRef.current) setValue(initial);
  }, [initial]);

  // Debounced live search.
  useEffect(() => {
    if (value.trim() === initial.trim()) return;
    const t = setTimeout(() => onSearchRef.current(value.trim()), 400);
    return () => clearTimeout(t);
  }, [value, initial]);

  // "/" focuses the search box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key !== "/" || e.metaKey || e.ctrlKey) return;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <form
      role="search"
      className="relative min-w-[12rem] flex-1 sm:max-w-xs"
      onSubmit={(e) => {
        e.preventDefault();
        onSearchRef.current(value.trim());
      }}
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search this library…"
        aria-label="Search the library"
        className="h-9 w-full rounded-full border border-input bg-card pl-9 pr-8 text-sm transition-shadow placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setValue("");
            onSearchRef.current("");
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-full border border-border px-1.5 text-[10px] text-muted-foreground sm:block">
          /
        </kbd>
      )}
    </form>
  );
}

/** Collapses its children to `collapsedHeight` with a "more" toggle when they overflow. */
function useCollapsible(collapsedHeight: number, deps: unknown[]) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflows(el.scrollHeight > collapsedHeight + 2);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { ref, overflows, expanded, setExpanded };
}

function TagBar({
  selected,
  facets,
  onToggle,
  onClear,
}: {
  selected: string[];
  facets: TagFacet[];
  onToggle: (tag: string) => void;
  onClear?: () => void;
}) {
  const { ref, overflows, expanded, setExpanded } = useCollapsible(28, [facets, selected]);
  if (selected.length === 0 && facets.length === 0 && !onClear) return null;

  return (
    <div className="flex items-start gap-2">
      <div
        ref={ref}
        className={cn("flex min-w-0 flex-1 flex-wrap gap-1.5 overflow-hidden", !expanded && "max-h-7")}
      >
        {selected.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onToggle(t)}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-full pl-2.5 pr-1.5 text-xs font-medium",
              t.startsWith("pose:")
                ? "bg-pose text-white"
                : "bg-primary text-primary-foreground",
            )}
            aria-label={`Remove tag ${tagLabel(t)}`}
          >
            <span className="capitalize">{tagLabel(t)}</span>
            <X className="h-3.5 w-3.5 opacity-80" />
          </button>
        ))}
        {facets.map((f) => (
          <button
            key={f.name}
            type="button"
            onClick={() => onToggle(f.name)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors",
              f.name.startsWith("pose:")
                ? "border-pose/40 text-pose hover:bg-pose/10"
                : "border-border bg-card text-foreground/80 hover:border-foreground/60 hover:text-foreground",
            )}
          >
            <span className="capitalize">{tagLabel(f.name)}</span>
            <span className="tabular-nums text-[10px] text-muted-foreground">{nf.format(f.count)}</span>
          </button>
        ))}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {overflows ? (
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="inline-flex h-7 items-center gap-0.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-expanded={expanded}
          >
            {expanded ? "Less" : "More tags"}
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} />
          </button>
        ) : null}
        {onClear ? (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex h-7 items-center rounded-full px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            Reset
          </button>
        ) : null}
        <Link
          href="/search/pose"
          title="Search by pose"
          className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-primary hover:bg-accent"
        >
          <ScanSearch className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Pose search</span>
        </Link>
      </div>
    </div>
  );
}

function SubfolderStrip({
  nodes,
  hrefForFolder,
}: {
  nodes: { name: string; path: string; count: number; children: unknown[] }[];
  hrefForFolder: (path: string) => string;
}) {
  const { ref, overflows, expanded, setExpanded } = useCollapsible(32, [nodes]);
  return (
    <div className="mb-5 flex items-start gap-2">
      <div ref={ref} className={cn("flex min-w-0 flex-1 flex-wrap gap-1.5 overflow-hidden", !expanded && "max-h-8")}>
        {nodes.map((n) => (
          <Link
            key={n.path}
            href={hrefForFolder(n.path)}
            title={n.name}
            className="group inline-flex h-8 max-w-[18rem] items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium transition-all hover:-translate-y-0.5 hover:border-foreground/60"
          >
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
            <span className="truncate">{n.name}</span>
            <span className="shrink-0 tabular-nums text-[10px] font-normal text-muted-foreground">
              {nf.format(n.count)}
            </span>
            {n.children.length > 0 ? (
              <ChevronRight className="-mr-1 h-3 w-3 shrink-0 text-muted-foreground" />
            ) : null}
          </Link>
        ))}
      </div>
      {overflows ? (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-expanded={expanded}
        >
          {expanded ? "Less" : `All ${nodes.length} folders`}
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} />
        </button>
      ) : null}
    </div>
  );
}
