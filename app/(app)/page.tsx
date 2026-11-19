import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, ArrowUpRight, Clock, Play } from "lucide-react";
import { getHomeSections, listReferences, type ReferenceListItem } from "@/services/references";
import { listPopularTags } from "@/services/tags";
import { HeroMosaic } from "@/ui/hero-mosaic";
import { RefImage } from "@/ui/ref-image";
import { PlanTimeline } from "@/ui/plan-timeline";
import { PROGRAMS, formatDuration, planTotals, serializePlan } from "@/domain/practice-plan";

export const dynamic = "force-dynamic";

async function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch {
    return fallback;
  }
}

export default async function LabHome() {
  const seed = `${Math.floor(Math.random() * 1e9)}`;
  const [wall, explore, sections, tags] = await Promise.all([
    safe(listReferences({ sort: "random", randomSeed: seed, pageSize: 28 }), null),
    safe(listReferences({ sort: "random", randomSeed: `${seed}x`, pageSize: 24 }), null),
    safe(getHomeSections({ folderCount: 3 }), []),
    safe(listPopularTags(22), []),
  ]);

  const total = wall?.total ?? 0;

  return (
    <div className="space-y-24 pb-16 md:space-y-32">
      {/* ───────────────── Hero ───────────────── */}
      <section className="relative mx-auto grid max-w-7xl gap-10 px-4 pt-6 md:px-6 lg:min-h-[78vh] lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-0">
        <div className="relative z-10 space-y-8">
          <p
            className="dd-rise inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground"
            style={{ ["--d" as string]: 0 }}
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
            </span>
            {total ? `${total.toLocaleString("en")} reference poses ready` : "Figure drawing, timed"}
          </p>

          <h1 className="font-serif dd-rise text-[3.4rem] leading-[0.92] sm:text-7xl lg:text-[5.6rem]" style={{ ["--d" as string]: 1 }}>
            Draw what
            <br />
            you{" "}
            <span className="relative inline-block italic text-primary">
              see
              <svg viewBox="0 0 200 24" className="dd-scribble absolute -bottom-2 left-0 h-4 w-full" preserveAspectRatio="none" aria-hidden>
                <path d="M4 16 C 40 6, 80 22, 120 12 S 180 8, 196 14" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
              </svg>
            </span>
            ,<br />
            <span className="text-muted-foreground">not what you know.</span>
          </h1>

          <p className="dd-rise max-w-md text-base leading-relaxed text-foreground/80 md:text-lg" style={{ ["--d" as string]: 2 }}>
            Timed figure-drawing sessions from a hand-picked library. Pick a pace, pour a drink, and let the poses roll.
          </p>

          <div className="dd-rise flex flex-wrap items-center gap-3" style={{ ["--d" as string]: 3 }}>
            <Link
              href={`/practice/session?plan=${serializePlan(PROGRAMS[1]!.plan)}` as Route}
              className="group inline-flex items-center gap-3 rounded-full bg-foreground py-2 pl-2 pr-6 text-sm font-semibold text-background shadow-lifted transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <span className="grid h-10 w-10 place-items-center rounded-full bg-primary text-primary-foreground transition-transform duration-300 group-hover:scale-110">
                <Play className="h-4 w-4 fill-current" />
              </span>
              Start a life class
              <span className="font-normal opacity-60">· {formatDuration(planTotals(PROGRAMS[1]!.plan).seconds)}</span>
            </Link>
            <Link
              href="/practice"
              className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              Build my own <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="dd-rise relative -mx-4 h-[340px] sm:h-[420px] lg:mx-0 lg:h-[680px]" style={{ ["--d" as string]: 2 }}>
          {wall && wall.items.length > 0 ? <HeroMosaic items={wall.items} /> : <EmptyWall />}
        </div>
      </section>

      {/* ───────────────── Programs ───────────────── */}
      <section className="mx-auto max-w-7xl px-4 md:px-6">
        <SectionHead kicker="One tap to start" title="Pick a pace" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PROGRAMS.map((p, i) => {
            const t = planTotals(p.plan);
            return (
              <Link
                key={p.id}
                href={`/practice/session?plan=${serializePlan(p.plan)}` as Route}
                className="dd-reveal group relative flex flex-col justify-between gap-8 overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lifted"
              >
                <div className="flex items-start justify-between">
                  <span className="font-serif text-5xl leading-none text-border transition-colors group-hover:text-primary">
                    0{i + 1}
                  </span>
                  <span className="grid h-9 w-9 place-items-center rounded-full border border-border transition-all duration-300 group-hover:rotate-45 group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
                <div className="space-y-3">
                  <div>
                    <h3 className="text-lg font-semibold">{p.name}</h3>
                    <p className="text-sm text-muted-foreground">{p.blurb}</p>
                  </div>
                  <PlanTimeline plan={p.plan} />
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" /> {formatDuration(t.seconds)} · {t.poses} poses
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ───────────────── Subjects ───────────────── */}
      {tags.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 md:px-6">
          <SectionHead kicker="Practice by subject" title="What do you feel like drawing?" />
          <div className="mt-8 flex flex-wrap gap-2.5">
            {tags.map((t, i) => (
              <Link
                key={t.name}
                href={`/practice?tags=${encodeURIComponent(t.name)}` as Route}
                className="dd-reveal group inline-flex items-baseline gap-2 rounded-full border border-border bg-card px-4 py-2 transition-all duration-300 hover:-translate-y-0.5 hover:border-foreground hover:bg-foreground hover:text-background"
                style={{ fontSize: `${Math.max(0.85, 1.35 - i * 0.025)}rem` }}
              >
                <span className="font-serif">{t.name}</span>
                <span className="text-[0.65rem] font-medium tabular-nums opacity-50">{t.count}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* ───────────────── Collections ───────────────── */}
      {sections.slice(0, 4).map((s) => (
        <section key={s.id} className="space-y-6">
          <div className="mx-auto max-w-7xl px-4 md:px-6">
            <SectionHead
              kicker={s.subtitle ?? "Collection"}
              title={s.title}
              href={(s.href as Route | undefined) ?? undefined}
            />
          </div>
          <div className="dd-rail flex gap-4 overflow-x-auto scroll-pl-4 px-4 pb-4 md:scroll-pl-[max(1.5rem,calc((100vw_-_80rem)/2_+_1.5rem))] md:px-[max(1.5rem,calc((100vw_-_80rem)/2_+_1.5rem))]">
            {s.items.slice(0, 14).map((it) => (
              <RailCard key={it.id} item={it} />
            ))}
          </div>
        </section>
      ))}

      {/* ───────────────── Explore ───────────────── */}
      {explore && explore.items.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 md:px-6">
          <SectionHead kicker="Serendipity" title="Keep exploring" href="/library" />
          <div className="mt-8 columns-2 gap-3 md:columns-3 lg:columns-4 [&>*]:mb-3">
            {explore.items.map((it) => (
              <Link
                key={it.id}
                href={`/library/${it.id}` as Route}
                className="dd-reveal group relative block break-inside-avoid overflow-hidden rounded-2xl bg-muted"
                style={{ aspectRatio: it.width && it.height ? `${it.width} / ${it.height}` : "3 / 4" }}
              >
                <RefImage
                  src={it.thumbnailUrl}
                  fallbackSrc={it.url}
                  alt={it.title ?? it.filename}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/70 via-black/0 to-transparent p-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                  <div className="flex flex-wrap gap-1">
                    {it.tags.slice(0, 3).map((t) => (
                      <span key={t} className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function SectionHead({ kicker, title, href }: { kicker: string; title: string; href?: Route }) {
  return (
    <div className="dd-reveal flex items-end justify-between gap-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">{kicker}</p>
        <h2 className="font-serif text-4xl leading-none md:text-5xl">{title}</h2>
      </div>
      {href ? (
        <Link
          href={href}
          className="group hidden shrink-0 items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
        >
          View all
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </Link>
      ) : null}
    </div>
  );
}

function RailCard({ item }: { item: ReferenceListItem }) {
  const ratio = item.width && item.height ? item.width / item.height : 0.75;
  return (
    <Link
      href={`/library/${item.id}` as Route}
      className="group relative h-64 shrink-0 overflow-hidden rounded-2xl bg-muted shadow-soft md:h-80"
      style={{ aspectRatio: `${Math.min(1.35, Math.max(0.55, ratio))}` }}
    >
      <RefImage
        src={item.thumbnailUrl}
        fallbackSrc={item.url}
        alt={item.title ?? item.filename}
        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
      />
      <div className="absolute inset-x-2 bottom-2 flex translate-y-2 items-center justify-between rounded-xl bg-black/45 px-3 py-2 text-xs text-white opacity-0 backdrop-blur-md transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
        <span className="truncate">{item.title ?? item.filename}</span>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
      </div>
    </Link>
  );
}

function EmptyWall() {
  return (
    <div className="grid h-full grid-cols-3 gap-3 p-2">
      {Array.from({ length: 9 }).map((_, i) => (
        <div key={i} className="dd-skeleton rounded-2xl" />
      ))}
    </div>
  );
}
