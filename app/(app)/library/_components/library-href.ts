/**
 * Library URL state, shared by the server page (redirects, links) and the client explorer.
 * Kept out of the "use client" explorer module so the server can call it.
 */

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
