"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { ReferenceListItem } from "@/services/references";
import { MasonryGrid } from "./MasonryGrid";

const PREFETCH_ROOT_MARGIN = "1200px 0px";

interface InfiniteMasonryProps {
  initialItems: ReferenceListItem[];
  initialPage: number;
  totalPages: number;
  /** URL of the JSON endpoint for a page (`{ items: ReferenceListItem[] }`). */
  pageUrl: (page: number) => string;
  /** Shown once every page is loaded. */
  endLabel?: string;
}

export function InfiniteMasonry({
  initialItems,
  initialPage,
  totalPages,
  pageUrl,
  endLabel,
}: InfiniteMasonryProps) {
  const [items, setItems] = useState(initialItems);
  const [page, setPage] = useState(initialPage);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const loadingRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const pageUrlRef = useRef(pageUrl);
  pageUrlRef.current = pageUrl;
  const hasMore = page < totalPages;

  useEffect(() => {
    setItems(initialItems);
    setPage(initialPage);
    setStatus("idle");
    loadingRef.current = false;
  }, [initialItems, initialPage]);

  const loadMore = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setStatus("loading");
    const nextPage = page + 1;
    try {
      const res = await fetch(pageUrlRef.current(nextPage));
      if (!res.ok) throw new Error(`Failed to load page ${nextPage}`);
      const data = (await res.json()) as { items: ReferenceListItem[] };
      setItems((prev) => {
        const seen = new Set(prev.map((i) => i.id));
        const appended = data.items.filter((i) => !seen.has(i.id));
        return appended.length > 0 ? [...prev, ...appended] : prev;
      });
      setPage(nextPage);
      setStatus("idle");
    } catch {
      setStatus("error");
    } finally {
      loadingRef.current = false;
    }
  }, [page]);

  useEffect(() => {
    if (!hasMore || status !== "idle") return;
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadMore();
      },
      { rootMargin: PREFETCH_ROOT_MARGIN },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMore, status]);

  if (items.length === 0) return null;

  return (
    <div>
      <MasonryGrid items={items} complete={!hasMore} />
      <div ref={sentinelRef} className="flex min-h-16 items-center justify-center py-6">
        {status === "loading" ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading more" />
        ) : status === "error" ? (
          <p className="text-sm text-muted-foreground">
            Could not load more images.{" "}
            <button
              type="button"
              className="font-medium text-primary underline-offset-2 hover:underline"
              onClick={() => void loadMore()}
            >
              Try again
            </button>
          </p>
        ) : !hasMore && endLabel ? (
          <p className="text-xs text-muted-foreground">{endLabel}</p>
        ) : null}
      </div>
    </div>
  );
}
