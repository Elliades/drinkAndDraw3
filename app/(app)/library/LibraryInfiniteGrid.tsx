"use client";

import { useCallback } from "react";
import type { ReferenceListItem } from "@/services/references";
import { InfiniteMasonry } from "./_components/InfiniteMasonry";

const PAGE_SIZE = 48;

export interface LibraryGridFilters {
  folder?: string;
  tags: string[];
  q?: string;
  sort: "recent" | "random" | "new";
  seed?: string;
}

interface LibraryInfiniteGridProps {
  initialItems: ReferenceListItem[];
  initialPage: number;
  totalPages: number;
  filters: LibraryGridFilters;
  endLabel?: string;
}

function buildFetchUrl(page: number, filters: LibraryGridFilters): string {
  const sp = new URLSearchParams();
  sp.set("page", String(page));
  sp.set("pageSize", String(PAGE_SIZE));
  if (filters.folder) sp.set("folder", filters.folder);
  if (filters.q) sp.set("q", filters.q);
  for (const t of filters.tags) sp.append("tag", t);
  if (filters.sort === "random" || filters.sort === "new") {
    sp.set("sort", filters.sort);
    if (filters.seed) sp.set("seed", filters.seed);
  }
  return `/api/library/references?${sp.toString()}`;
}

export function LibraryInfiniteGrid({ filters, ...rest }: LibraryInfiniteGridProps) {
  const key = JSON.stringify(filters);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pageUrl = useCallback((page: number) => buildFetchUrl(page, filters), [key]);
  return <InfiniteMasonry {...rest} pageUrl={pageUrl} />;
}
