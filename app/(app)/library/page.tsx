import { redirect } from "next/navigation";
import { SearchX } from "lucide-react";
import Link from "next/link";
import { listFolders, listReferences, listTagFacets } from "@/services/references";
import { LibraryInfiniteGrid } from "./LibraryInfiniteGrid";
import { LibraryExplorer } from "./_components/LibraryExplorer";
import { libraryHref, type LibraryState } from "./_components/library-href";

interface PageProps {
  searchParams: Promise<{
    folder?: string;
    tag?: string | string[];
    q?: string;
    page?: string;
    sort?: string;
    seed?: string;
  }>;
}

export const dynamic = "force-dynamic";

const PAGE_SIZE = 48;

export default async function LibraryPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const state: LibraryState = {
    folder: params.folder || undefined,
    tags: params.tag ? (Array.isArray(params.tag) ? params.tag : [params.tag]).filter(Boolean) : [],
    q: params.q?.trim() || undefined,
    sort: params.sort === "random" ? "random" : params.sort === "new" ? "new" : "recent",
    seed: params.seed,
  };

  // Legacy paginated URLs and seedless shuffles get a canonical, shareable URL.
  if ((params.page && params.page !== "1") || (state.sort !== "recent" && state.seed === undefined)) {
    const seed =
      state.sort !== "recent" ? (state.seed ?? `${Math.floor(Math.random() * 1_000_000_000)}`) : undefined;
    redirect(libraryHref({ ...state, seed }));
  }

  const filters = { folder: state.folder, tags: state.tags, search: state.q };
  const [result, folders, facets] = await Promise.all([
    listReferences({
      ...filters,
      page: 1,
      pageSize: PAGE_SIZE,
      sort: state.sort,
      randomSeed: state.seed,
    }),
    listFolders(),
    listTagFacets(filters, 40).catch(() => []),
  ]);

  const note =
    state.sort === "random"
      ? "shuffled"
      : state.sort === "new" && result.newReferences
        ? result.newReferences.mode === "today"
          ? `added or updated today (${result.newReferences.dayLabelUtc}, UTC)`
          : "nothing new today, showing the last 14 days"
        : undefined;

  const gridKey = [state.folder ?? "", state.q ?? "", state.tags.join(","), state.sort, state.seed ?? ""].join("|");

  return (
    <LibraryExplorer
      state={state}
      folders={folders.map((f) => ({ path: f.path, count: f.count }))}
      facets={facets}
      total={result.total}
      note={note}
    >
      {result.items.length > 0 ? (
        <LibraryInfiniteGrid
          key={gridKey}
          initialItems={result.items}
          initialPage={result.page}
          totalPages={result.totalPages}
          filters={{ folder: state.folder, tags: state.tags, q: state.q, sort: state.sort, seed: state.seed }}
          endLabel={`That's all ${result.total.toLocaleString("en-US")} images.`}
        />
      ) : (
        <div className="dd-rise flex flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-card/50 px-6 py-20 text-center">
          <SearchX className="mb-4 h-10 w-10 text-primary" strokeWidth={1.5} />
          <p className="font-serif text-3xl">Nothing on this page.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Try removing a tag or searching another word.
          </p>
          <Link
            href={libraryHref({ tags: [], sort: state.sort })}
            className="mt-6 rounded-full bg-foreground px-5 py-2.5 text-sm font-semibold text-background transition-transform hover:-translate-y-0.5"
          >
            Show the whole library
          </Link>
        </div>
      )}
    </LibraryExplorer>
  );
}
