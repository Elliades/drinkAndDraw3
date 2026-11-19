import Link from "next/link";
import { notFound } from "next/navigation";
import { ScanSearch } from "lucide-react";
import { TargetType } from "@prisma/client";
import { getOptionalUser } from "@/auth/guards";
import { getAdjacentReferenceIds, getReferenceById } from "@/services/references";
import { ArrowNavigation } from "./ArrowNavigation";
import { Badge } from "@/ui/badge";
import { SocialBar } from "@/ui/social-bar";
import { CommentSection } from "@/ui/comment-section";
import { PoseAnalyzerClient } from "@/features/pose/components/PoseAnalyzerClient";
import { listRelatedReferences } from "@/services/related-references";
import { ReferenceAdminPanel } from "./ReferenceAdminPanel";
import { RelatedReferencesGrid } from "./RelatedReferencesGrid";

interface PageProps {
  params: Promise<{ id: string }>;
}

export const dynamic = "force-dynamic";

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

  return (
    <div className="space-y-10">
      <ArrowNavigation prevId={adjacent.prevId} nextId={adjacent.nextId} />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <PoseAnalyzerClient src={ref.url} alt={ref.title ?? ref.filename} />
        <aside className="space-y-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {ref.folderPath || "(root)"}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">{ref.title ?? ref.filename}</h1>
            {ref.width && ref.height ? (
              <p className="text-sm text-muted-foreground">
                {ref.width} × {ref.height}
              </p>
            ) : null}
          </div>

          {ref.poseTags.length > 0 ? (
            <Link
              href={{ pathname: "/search/pose", query: { ref: ref.id } }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium transition-colors hover:border-primary hover:text-primary"
            >
              <ScanSearch className="h-4 w-4" />
              Find similar poses
            </Link>
          ) : null}

          {isAdmin ? (
            <ReferenceAdminPanel reference={ref} />
          ) : ref.tags.length > 0 || ref.poseTags.length > 0 ? (
            <div className="space-y-3">
              {ref.poseTags.length > 0 ? (
                <div>
                  <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Pose
                  </h2>
                  <div className="flex flex-wrap gap-1">
                    {ref.poseTags.map((t) => (
                      <Link key={t} href={{ pathname: "/library", query: { tag: t } }}>
                        <Badge className="cursor-pointer bg-violet-500/10 text-violet-700 hover:bg-violet-500/20 dark:text-violet-300">
                          {t.replace(/^pose:/, "")}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}
              {ref.userTags.length > 0 || ref.adminTags.length > 0 ? (
                <div>
                  <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Tags
                  </h2>
                  <div className="flex flex-wrap gap-1">
                    {[...ref.userTags, ...ref.adminTags].map((t) => (
                      <Link key={t} href={{ pathname: "/library", query: { tag: t } }}>
                        <Badge className="cursor-pointer hover:bg-primary/15">{t}</Badge>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No tags yet.</p>
          )}

          <SocialBar targetType={TargetType.REFERENCE} targetId={ref.id} />

          <div className="flex flex-col gap-2">
            <Link
              href={{ pathname: "/practice/session", query: { tags: ref.tags.join(",") } }}
              className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Practice with this image
            </Link>
            <Link
              href={
                ref.folderPath
                  ? { pathname: "/library", query: { folder: ref.folderPath } }
                  : "/library"
              }
              className="inline-flex h-10 items-center justify-center rounded-md border border-border px-4 text-sm font-medium hover:bg-secondary"
            >
              Back to library
            </Link>
          </div>

          <CommentSection targetType={TargetType.REFERENCE} targetId={ref.id} />
        </aside>
      </div>
      <RelatedReferencesGrid
        referenceId={ref.id}
        initialItems={related.items}
        totalPages={related.totalPages}
      />
    </div>
  );
}
