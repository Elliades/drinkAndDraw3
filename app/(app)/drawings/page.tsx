import Link from "next/link";
import type { Route } from "next";
import { Plus, Upload } from "lucide-react";
import { requireUser } from "@/auth/guards";
import { listDrawings } from "@/services/drawings";
import { buttonClasses } from "@/ui/button";

interface PageProps {
  searchParams: Promise<{ page?: string }>;
}

export const dynamic = "force-dynamic";
export const metadata = { title: "My drawings" };

const fmt = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

/** Tiny stable tilt per drawing so the wall feels pinned by hand. */
function tilt(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 5) - 2) * 0.6;
}

export default async function MyDrawingsPage({ searchParams }: PageProps) {
  const user = await requireUser();
  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const result = await listDrawings({ ownerId: user.id, page, pageSize: 24 });

  return (
    <div className="page space-y-10 pt-8 md:pt-14">
      <header className="dd-rise flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="kicker mb-3">Sketchbook</p>
          <h1 className="font-serif text-5xl leading-[0.95] md:text-7xl">
            My <span className="italic">drawings</span>
          </h1>
          <p className="mt-3 text-muted-foreground">
            {result.total === 0
              ? "Nothing pinned yet."
              : `${result.total} drawing${result.total === 1 ? "" : "s"} · keep them to watch your line improve.`}
          </p>
        </div>
        <Link href="/drawings/new" className={buttonClasses("default", "default")}>
          <Upload className="h-4 w-4" /> Upload a drawing
        </Link>
      </header>

      {result.items.length === 0 ? (
        <Link
          href="/drawings/new"
          className="dd-rise group flex flex-col items-center justify-center gap-4 rounded-[2rem] border-2 border-dashed border-border px-6 py-24 text-center transition-colors hover:border-primary"
        >
          <svg viewBox="0 0 120 80" className="dd-scribble h-20 w-32 text-primary" aria-hidden style={{ ["--len" as string]: 300 }}>
            <path d="M10 60 C 30 10, 50 10, 60 40 S 90 70, 110 20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <p className="font-serif text-3xl">Your first sketch goes here.</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Photograph or scan a drawing from a session and upload it. You can link it to the reference you drew.
          </p>
          <span className={buttonClasses("ink", "sm")}>
            <Plus className="h-4 w-4" /> Upload
          </span>
        </Link>
      ) : (
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
          {result.items.map((d, i) => (
            <Link
              key={d.id}
              href={`/drawings/${d.id}` as Route}
              className="dd-reveal group block rounded-sm bg-card p-2.5 pb-4 shadow-soft transition-all duration-300 hover:z-10 hover:!rotate-0 hover:scale-[1.03] hover:shadow-lifted"
              style={{ transform: `rotate(${tilt(d.id)}deg)`, ["--d" as string]: i }}
            >
              <div className="relative aspect-square overflow-hidden bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={d.url} alt={d.title ?? d.filename} loading="lazy" className="h-full w-full object-cover" />
                {!d.isPublic ? (
                  <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur">
                    Private
                  </span>
                ) : null}
              </div>
              <div className="px-1 pt-3">
                <p className="line-clamp-1 font-serif text-xl leading-tight">{d.title ?? "Untitled"}</p>
                <p className="text-xs text-muted-foreground">{fmt.format(d.createdAt)}</p>
              </div>
            </Link>
          ))}
        </div>
      )}

      {result.totalPages > 1 ? (
        <nav className="flex items-center justify-center gap-2" aria-label="Pages">
          {Array.from({ length: result.totalPages }, (_, i) => i + 1).map((p) => (
            <Link
              key={p}
              href={`/drawings?page=${p}` as Route}
              aria-current={p === page ? "page" : undefined}
              className={
                p === page
                  ? "grid h-10 w-10 place-items-center rounded-full bg-foreground text-sm font-semibold text-background"
                  : "grid h-10 w-10 place-items-center rounded-full border border-border text-sm hover:border-foreground/50"
              }
            >
              {p}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
