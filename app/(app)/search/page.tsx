import Link from "next/link";
import type { Route } from "next";
import { searchEverything } from "@/services/search";
import { listPopularTags } from "@/services/tags";
import { SearchInput } from "@/ui/search-input";
import { SearchInfiniteSection } from "./SearchInfiniteSection";

interface PageProps {
  searchParams: Promise<{ q?: string }>;
}

export const dynamic = "force-dynamic";
export const metadata = { title: "Search" };

const EMPTY = { items: [], total: 0, page: 1, pageSize: 24, totalPages: 0 };

export default async function SearchPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const [result, popular] = await Promise.all([
    q ? searchEverything(q) : Promise.resolve({ references: EMPTY, drawings: EMPTY, users: EMPTY, total: 0 }),
    q ? Promise.resolve([]) : listPopularTags(16).catch(() => []),
  ]);

  const parts = [
    result.references.total ? `${result.references.total.toLocaleString("en")} references` : null,
    result.drawings.total ? `${result.drawings.total.toLocaleString("en")} drawings` : null,
    result.users.total ? `${result.users.total.toLocaleString("en")} people` : null,
  ].filter(Boolean);

  return (
    <div className="page space-y-12 pt-8 md:pt-14">
      <header className="dd-rise space-y-6">
        <div>
          <p className="kicker mb-3">Search</p>
          <h1 className="font-serif text-5xl leading-[0.95] md:text-7xl">
            {q ? (
              <>
                “<span className="italic text-primary">{q}</span>”
              </>
            ) : (
              <>
                Find your next <span className="italic">pose</span>.
              </>
            )}
          </h1>
          {q ? (
            <p className="mt-3 text-muted-foreground">
              {result.total ? `${result.total.toLocaleString("en")} matches · ${parts.join(" · ")}` : "No match. Try a broader word."}
            </p>
          ) : null}
        </div>
        <SearchInput defaultValue={q} size="lg" />
        {!q && popular.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <span className="mr-1 self-center text-sm text-muted-foreground">Try</span>
            {popular.map((t) => (
              <Link key={t.name} href={`/search?q=${encodeURIComponent(t.name)}` as Route} className="chip">
                {t.name}
              </Link>
            ))}
          </div>
        ) : null}
      </header>

      {q ? (
        <div className="space-y-14">
          <SearchInfiniteSection title="References" q={q} type="REFERENCE" initial={result.references} variant="grid" />
          <SearchInfiniteSection title="Drawings" q={q} type="DRAWING" initial={result.drawings} variant="grid" />
          <SearchInfiniteSection title="People" q={q} type="USER" initial={result.users} variant="users" />
        </div>
      ) : null}
    </div>
  );
}
