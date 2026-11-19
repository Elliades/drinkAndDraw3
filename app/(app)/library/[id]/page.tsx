import Link from "next/link";
import { notFound } from "next/navigation";
import type { Route } from "next";
import { ChevronLeft, Play, ScanSearch, Upload } from "lucide-react";
import { TargetType } from "@prisma/client";
import { getOptionalUser } from "@/auth/guards";
import { getAdjacentReferenceIds, getReferenceById } from "@/services/references";
import { SocialBar } from "@/ui/social-bar";
import { CommentSection } from "@/ui/comment-section";
import { PoseAnalyzerClient } from "@/features/pose/components/PoseAnalyzerClient";
import { listRelatedReferences } from "@/services/related-references";
import { formatDuration, segmentColor } from "@/domain/practice-plan";
import { ArrowNavigation } from "./ArrowNavigation";
import { ReferenceAdminPanel } from "./ReferenceAdminPanel";
import { RelatedReferencesGrid } from "./RelatedReferencesGrid";

interface PageProps {
  params: Promise<{ id: string }>;
}

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps) {
  const { id } = await params;
  const ref = await getReferenceById(id).catch(() => null);
  return { title: ref ? (ref.title ?? ref.filename) : "Reference" };
}

const DRAW_NOW = [30, 60, 120, 300, 600];

export default async function ReferenceDetailPage({ params }: PageProps) {
  const { id } = await params;
  const ref = await getReferenceById(id);
  if (!ref) notFound();
  const [user, related, adjacent] = await Promise.all([
    getOptionalUser(),
    listRelatedReferences(ref.id, { page: 1, pageSize: 30 }),
    getAdjacentReferenceIds(ref.id),
  ]);
  const isAdmin = user?.role === "ADMIN";
  const folderLeaf = ref.folderPath ? ref.folderPath.split("/").slice(-1)[0] : "Library";
  const backHref = ref.folderPath
    ? ({ pathname: "/library", query: { folder: ref.folderPath } } as const)
    : ("/library" as const);
  const otherTags = [...ref.userTags, ...ref.adminTags];

  return (
    <div className="page space-y-16 pt-4 md:pt-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          href={backHref}
          className="group inline-flex min-w-0 items-center gap-1.5 rounded-full py-2 pr-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-x-0.5" />
          <span className="truncate">{folderLeaf}</span>
        </Link>
        <ArrowNavigation prevId={adjacent.prevId} nextId={adjacent.nextId} />
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="dd-rise min-w-0 rounded-[2rem] bg-muted p-2 shadow-soft md:p-3">
          <PoseAnalyzerClient src={ref.url} alt={ref.title ?? ref.filename} />
        </div>

        <aside className="min-w-0 space-y-8 lg:sticky lg:top-24">
          <header className="dd-rise space-y-2" style={{ ["--d" as string]: 1 }}>
            <p className="kicker truncate">{ref.folderPath || "Library"}</p>
            <h1 className="break-words font-serif text-4xl leading-[1.05] md:text-5xl">{ref.title ?? ref.filename}</h1>
            {ref.width && ref.height ? (
              <p className="text-sm tabular-nums text-muted-foreground">
                {ref.width} × {ref.height} px · {ref.width >= ref.height ? "landscape" : "portrait"}
              </p>
            ) : null}
          </header>

          {/* Draw it now */}
          <section className="dd-rise rounded-3xl border border-border bg-card p-5 shadow-soft" style={{ ["--d" as string]: 2 }}>
            <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Play className="h-4 w-4 fill-primary text-primary" /> Draw this pose now
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {DRAW_NOW.map((s) => (
                <Link
                  key={s}
                  href={`/practice/session?plan=${s}x1&ref=${ref.id}` as Route}
                  className="group relative overflow-hidden rounded-2xl border border-border py-3 text-center text-sm font-semibold tabular-nums transition-all hover:-translate-y-0.5 hover:border-transparent hover:text-white"
                >
                  <span
                    className="absolute inset-0 translate-y-full transition-transform duration-300 group-hover:translate-y-0"
                    style={{ background: segmentColor(s) }}
                    aria-hidden
                  />
                  <span className="relative">{formatDuration(s)}</span>
                </Link>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
              {ref.poseTags.length > 0 ? (
                <Link
                  href={{ pathname: "/search/pose", query: { ref: ref.id } }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-foreground hover:text-background"
                >
                  <ScanSearch className="h-3.5 w-3.5" /> Similar poses
                </Link>
              ) : null}
              <Link
                href={{ pathname: "/drawings/new", query: { referenceId: ref.id } }}
                className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-foreground hover:text-background"
              >
                <Upload className="h-3.5 w-3.5" /> I drew it, upload
              </Link>
            </div>
          </section>

          <div className="dd-rise" style={{ ["--d" as string]: 3 }}>
            <SocialBar targetType={TargetType.REFERENCE} targetId={ref.id} />
          </div>

          {isAdmin ? (
            <ReferenceAdminPanel reference={ref} />
          ) : ref.poseTags.length > 0 || otherTags.length > 0 ? (
            <div className="space-y-4">
              {ref.poseTags.length > 0 ? (
                <TagGroup title="Pose">
                  {ref.poseTags.map((t) => (
                    <Link
                      key={t}
                      href={{ pathname: "/library", query: { tag: t } }}
                      className="rounded-full border border-pose/40 px-3 py-1 text-xs font-medium capitalize text-pose transition-colors hover:bg-pose hover:text-white"
                    >
                      {t.replace(/^pose:/, "").replace(/-/g, " ")}
                    </Link>
                  ))}
                </TagGroup>
              ) : null}
              {otherTags.length > 0 ? (
                <TagGroup title="Tags">
                  {otherTags.map((t) => (
                    <Link key={t} href={{ pathname: "/library", query: { tag: t } }} className="chip py-1 text-xs">
                      {t}
                    </Link>
                  ))}
                </TagGroup>
              ) : null}
            </div>
          ) : null}

          <CommentSection targetType={TargetType.REFERENCE} targetId={ref.id} />
        </aside>
      </div>

      <RelatedReferencesGrid referenceId={ref.id} initialItems={related.items} totalPages={related.totalPages} />
    </div>
  );
}

function TagGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{title}</h2>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}
