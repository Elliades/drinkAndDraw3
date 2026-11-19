"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Folder, FolderOpen, Images, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { filterFolderTree, type FolderTreeNode } from "./folder-tree";

const nf = new Intl.NumberFormat("en-US");

interface FolderTreeProps {
  tree: FolderTreeNode[];
  totalCount: number;
  currentFolder?: string;
  hrefForFolder: (path: string | undefined) => string;
  onNavigate?: () => void;
}

function ancestorsOf(path?: string): string[] {
  if (!path) return [];
  const parts = path.split("/");
  return parts.map((_, i) => parts.slice(0, i + 1).join("/"));
}

export function FolderTree({
  tree,
  totalCount,
  currentFolder,
  hrefForFolder,
  onNavigate,
}: FolderTreeProps) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(ancestorsOf(currentFolder)));
  const filtered = useMemo(() => filterFolderTree(tree, query), [tree, query]);
  const searching = query.trim().length > 0;
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    // Scroll only the panel (not the page) so the current folder is visible.
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active) return;
    const offset = active.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    nav.scrollTop += offset - nav.clientHeight / 2;
  }, []);

  const toggle = (path: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const renderNodes = (nodes: FolderTreeNode[], depth: number) =>
    nodes.map((node) => {
      const hasChildren = node.children.length > 0;
      const isOpen = searching || expanded.has(node.path);
      const isActive = currentFolder === node.path;
      const isAncestor = !isActive && !!currentFolder?.startsWith(`${node.path}/`);
      return (
        <li key={node.path}>
          <div
            className={cn(
              "group flex items-center rounded-xl pr-1.5 text-[13px] transition-colors",
              isActive
                ? "bg-foreground font-semibold text-background [&_svg]:text-primary"
                : isAncestor
                  ? "text-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
            style={{ paddingLeft: depth * 14 }}
          >
            <button
              type="button"
              aria-label={isOpen ? `Collapse ${node.name}` : `Expand ${node.name}`}
              aria-expanded={hasChildren ? isOpen : undefined}
              disabled={!hasChildren}
              onClick={() => toggle(node.path)}
              className="flex h-7 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground disabled:opacity-0"
            >
              <ChevronRight className={cn("h-3.5 w-3.5 transition-transform", isOpen && "rotate-90")} />
            </button>
            <Link
              href={hrefForFolder(node.path)}
              onClick={onNavigate}
              title={node.name}
              aria-current={isActive ? "page" : undefined}
              className="flex min-w-0 flex-1 items-center gap-1.5 py-1"
            >
              {isActive || (isOpen && hasChildren) ? (
                <FolderOpen className={cn("h-3.5 w-3.5 shrink-0", isActive && "text-primary")} />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{node.name}</span>
              <span className="ml-auto pl-2 text-[11px] font-normal tabular-nums text-muted-foreground">
                {nf.format(node.count)}
              </span>
            </Link>
          </div>
          {hasChildren && isOpen ? (
            <ul
              className="relative before:absolute before:bottom-1 before:left-[var(--guide)] before:top-0 before:w-px before:bg-border"
              style={{ ["--guide" as string]: `${depth * 14 + 12}px` }}
            >
              {renderNodes(node.children, depth + 1)}
            </ul>
          ) : null}
        </li>
      );
    });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative mb-2 shrink-0">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter folders…"
          className="h-9 w-full rounded-full border border-input bg-background pl-8 pr-7 text-[13px] placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent"
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear folder filter"
            onClick={() => setQuery("")}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <div className="mb-1 flex shrink-0 items-center justify-between px-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Folders
        </span>
        {!searching && expanded.size > 0 ? (
          <button
            type="button"
            onClick={() => setExpanded(new Set())}
            className="text-[11px] text-muted-foreground hover:text-foreground"
          >
            Collapse all
          </button>
        ) : null}
      </div>
      <nav ref={navRef} className="-mr-2 min-h-0 flex-1 overflow-y-auto pr-2 [scrollbar-width:thin]">
        <Link
          href={hrefForFolder(undefined)}
          onClick={onNavigate}
          className={cn(
            "mb-0.5 flex items-center gap-1.5 rounded-xl py-1.5 pl-2 pr-1.5 text-[13px] transition-colors",
            !currentFolder
              ? "bg-foreground font-semibold text-background [&_svg]:text-primary"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <Images className="ml-1 h-3.5 w-3.5 shrink-0" />
          All references
          <span className="ml-auto text-[11px] font-normal tabular-nums text-muted-foreground">
            {nf.format(totalCount)}
          </span>
        </Link>
        {filtered.length > 0 ? (
          <ul>{renderNodes(filtered, 0)}</ul>
        ) : (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">No folder matches “{query}”.</p>
        )}
      </nav>
    </div>
  );
}
