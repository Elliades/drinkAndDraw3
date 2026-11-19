"use client";

import { useCallback } from "react";
import type { ReferenceListItem } from "@/services/references";
import { InfiniteMasonry } from "../_components/InfiniteMasonry";

const PAGE_SIZE = 30;

interface RelatedReferencesGridProps {
  referenceId: string;
  initialItems: ReferenceListItem[];
  totalPages: number;
}

/** Infinite "more like this" feed: most similar first, drifting further away as you scroll. */
export function RelatedReferencesGrid({
  referenceId,
  initialItems,
  totalPages,
}: RelatedReferencesGridProps) {
  const pageUrl = useCallback(
    (page: number) =>
      `/api/library/references/${encodeURIComponent(referenceId)}/related?page=${page}&pageSize=${PAGE_SIZE}`,
    [referenceId],
  );
  if (initialItems.length === 0) return null;
  return (
    <section className="space-y-6">
      <div><p className="kicker mb-2">Keep going</p><h2 className="font-serif text-4xl md:text-5xl">More like this</h2></div>
      <InfiniteMasonry
        key={referenceId}
        initialItems={initialItems}
        initialPage={1}
        totalPages={totalPages}
        pageUrl={pageUrl}
      />
    </section>
  );
}
