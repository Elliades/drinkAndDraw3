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
    <section className="space-y-4">
      <h2 className="text-lg font-semibold tracking-tight">More like this</h2>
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
