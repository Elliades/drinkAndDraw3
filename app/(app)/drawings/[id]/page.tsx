import Link from "next/link";
import { notFound } from "next/navigation";
import type { Route } from "next";
import { ArrowUpRight, Plus, Trash2, X } from "lucide-react";
import { TargetType } from "@prisma/client";
import { getOptionalUser } from "@/auth/guards";
import { getDrawingById } from "@/services/drawings";
import { getReferenceById } from "@/services/references";
import { Button } from "@/ui/button";
import { SocialBar } from "@/ui/social-bar";
import { CommentSection } from "@/ui/comment-section";
import { prisma } from "@/db/client";
import { addDrawingTagAction, deleteDrawingAction, removeDrawingTagAction } from "./actions";
import { CompareSlider } from "./CompareSlider";

interface PageProps {
  params: Promise<{ id: string }>;
}

export const dynamic = "force-dynamic";

const fmt = new Intl.DateTimeFormat("en", { dateStyle: "long" });

export default async function DrawingDetailPage({ params }: PageProps) {
  const { id } = await params;
  const drawing = await getDrawingById(id);
  if (!drawing) notFound();

  const [viewer, owner, reference] = await Promise.all([
    getOptionalUser(),
    prisma.drawing.findUnique({
      where: { id },
      select: { ownerId: true, owner: { select: { handle: true, name: true } } },
    }),
    drawing.referenceId ? getReferenceById(drawing.referenceId).catch(() => null) : Promise.resolve(null),
  ]);
  const isOwner = !!viewer && owner?.ownerId === viewer.id;
  const title = drawing.title ?? "Untitled";

  return (
    <div className="page grid gap-10 pt-6 md:pt-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <div className="dd-rise min-w-0 space-y-3">
        <div className="rounded-[2rem] bg-muted p-2 shadow-soft md:p-3">
          {reference ? (
            <CompareSlider
              drawing={{ src: drawing.url, alt: title }}
              reference={{ src: reference.thumbnailUrl, fallbackSrc: reference.url, alt: reference.title ?? reference.filename }}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={drawing.url} alt={title} className="h-auto w-full rounded-[1.6rem] bg-card object-contain" />
          )}
        </div>
        {reference ? (
          <p className="text-center text-xs text-muted-foreground">Drag the handle to compare with the reference.</p>
        ) : null}
      </div>

      <aside className="min-w-0 space-y-8 lg:sticky lg:top-24">
        <header className="dd-rise space-y-2" style={{ ["--d" as string]: 1 }}>
          <p className="kicker">Drawing</p>
          <h1 className="break-words font-serif text-4xl leading-[1.05] md:text-5xl">{title}</h1>
          <p className="text-sm text-muted-foreground">
            by{" "}
            {owner?.owner.handle ? (
              <Link href={`/u/${owner.owner.handle}` as Route} className="font-semibold text-foreground hover:text-primary">
                @{owner.owner.handle}
              </Link>
            ) : (
              (owner?.owner.name ?? "unknown")
            )}{" "}
            · {fmt.format(drawing.createdAt)}
          </p>
        </header>

        {reference ? (
          <Link
            href={`/library/${reference.id}` as Route}
            className="dd-rise group flex items-center gap-3 rounded-3xl border border-border bg-card p-2 pr-4 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lifted"
            style={{ ["--d" as string]: 2 }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={reference.thumbnailUrl} alt="" className="h-16 w-14 rounded-2xl object-cover" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted-foreground">Drawn from</span>
              <span className="block truncate text-sm font-semibold">{reference.title ?? reference.filename}</span>
            </span>
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        ) : null}

        <SocialBar targetType={TargetType.DRAWING} targetId={drawing.id} />

        <div>
          <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Tags</h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {drawing.tags.length === 0 && !isOwner ? <p className="text-sm text-muted-foreground">No tags.</p> : null}
            {drawing.tags.map((t) =>
              isOwner ? (
                <form key={t} action={removeDrawingTagAction}>
                  <input type="hidden" name="drawingId" value={drawing.id} />
                  <input type="hidden" name="tagName" value={t} />
                  <button type="submit" className="chip group py-1 text-xs hover:border-destructive hover:text-destructive" aria-label={`Remove tag ${t}`}>
                    {t} <X className="h-3 w-3 opacity-50 group-hover:opacity-100" />
                  </button>
                </form>
              ) : (
                <span key={t} className="chip py-1 text-xs">
                  {t}
                </span>
              ),
            )}
            {isOwner ? (
              <form action={addDrawingTagAction} className="inline-flex items-center rounded-full border border-dashed border-border bg-card pl-3 focus-within:border-primary">
                <input type="hidden" name="drawingId" value={drawing.id} />
                <input name="tagName" placeholder="add tag" aria-label="New tag" className="w-24 bg-transparent py-1 text-xs outline-none" />
                <button type="submit" aria-label="Add tag" className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:text-primary">
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : null}
          </div>
        </div>

        <CommentSection targetType={TargetType.DRAWING} targetId={drawing.id} />

        {isOwner ? (
          <form action={deleteDrawingAction} className="border-t border-border pt-6">
            <input type="hidden" name="drawingId" value={drawing.id} />
            <Button type="submit" variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
              <Trash2 className="h-4 w-4" /> Delete this drawing
            </Button>
          </form>
        ) : null}
      </aside>
    </div>
  );
}
