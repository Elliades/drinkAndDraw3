"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { Check, Minus, Play, Plus, Search, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { RefImage } from "@/ui/ref-image";
import { PlanTimeline } from "@/ui/plan-timeline";
import {
  PROGRAMS,
  formatDuration,
  planTotals,
  segmentColor,
  serializePlan,
  type Segment,
} from "@/domain/practice-plan";
import { textMatchesQuery } from "@/domain/textQuery";

const DURATIONS = [15, 30, 45, 60, 120, 180, 300, 600, 900];

interface PreviewItem {
  id: string;
  url: string;
  thumbnailUrl: string;
  title: string | null;
  filename: string;
}

interface Props {
  tags: { name: string; count: number }[];
  initialTags: string[];
  initialPlan: Segment[];
}

export function SessionBuilder({ tags, initialTags, initialPlan }: Props) {
  const router = useRouter();
  const [plan, setPlan] = useState<Segment[]>(
    initialPlan.length ? initialPlan : PROGRAMS[1]!.plan.map((s) => ({ ...s })),
  );
  const [selected, setSelected] = useState<string[]>(initialTags);
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<{ total: number; items: PreviewItem[] } | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(true);

  const totals = planTotals(plan);
  const activeProgram = PROGRAMS.find((p) => serializePlan(p.plan) === serializePlan(plan))?.id;

  // Live preview of what the session will pull from the library.
  useEffect(() => {
    const ctrl = new AbortController();
    setLoadingPreview(true);
    const params = new URLSearchParams({ sort: "random", seed: `${Date.now()}`, pageSize: "5" });
    selected.forEach((t) => params.append("tag", t));
    const timer = setTimeout(() => {
      fetch(`/api/library/references?${params}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d: { total: number; items: PreviewItem[] }) => setPreview({ total: d.total, items: d.items }))
        .catch(() => {})
        .finally(() => setLoadingPreview(false));
    }, 180);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [selected]);

  const visibleTags = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tags.filter((t) => !selected.includes(t.name) && textMatchesQuery(t.name, q));
  }, [tags, selected, query]);

  const updateSegment = (i: number, patch: Partial<Segment>) =>
    setPlan((p) => p.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const start = () => {
    const params = new URLSearchParams({ plan: serializePlan(plan) });
    if (selected.length) params.set("tags", selected.join(","));
    router.push(`/practice/session?${params}` as Route);
  };

  const notEnough = preview !== null && preview.total < totals.poses;
  const empty = preview !== null && preview.total === 0;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start">
      <div className="min-w-0 space-y-12">
        {/* ── Presets ── */}
        <Block step="01" title="Start from a program">
          <div className="dd-rail -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
            {PROGRAMS.map((p) => {
              const active = activeProgram === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlan(p.plan.map((s) => ({ ...s })))}
                  className={cn(
                    "w-40 shrink-0 space-y-3 rounded-2xl border p-4 text-left transition-all duration-300 sm:w-auto",
                    active
                      ? "border-foreground bg-foreground text-background shadow-lifted"
                      : "border-border bg-card hover:-translate-y-0.5 hover:border-muted-foreground",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{p.name}</span>
                    {active ? <Check className="h-4 w-4 text-primary" /> : null}
                  </div>
                  <PlanTimeline plan={p.plan} />
                  <span className="block text-xs opacity-60">{formatDuration(planTotals(p.plan).seconds)}</span>
                </button>
              );
            })}
          </div>
        </Block>

        {/* ── Rounds ── */}
        <Block step="02" title="Shape your rounds" aside={`${totals.poses} poses`}>
          <ol className="space-y-3">
            {plan.map((s, i) => (
              <li
                key={i}
                className="dd-rise relative overflow-hidden rounded-2xl border border-border bg-card p-4 pl-5 shadow-soft"
              >
                <span className="absolute inset-y-0 left-0 w-1.5 transition-colors" style={{ background: segmentColor(s.seconds) }} />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Round {i + 1}</p>
                  <div className="flex items-center gap-2">
                    <Stepper value={s.count} onChange={(count) => updateSegment(i, { count })} />
                    <button
                      type="button"
                      disabled={plan.length === 1}
                      onClick={() => setPlan((p) => p.filter((_, j) => j !== i))}
                      aria-label={`Remove round ${i + 1}`}
                      className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-primary disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="dd-rail -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1">
                  {DURATIONS.map((d) => {
                    const active = s.seconds === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => updateSegment(i, { seconds: d })}
                        className={cn(
                          "shrink-0 rounded-full px-3.5 py-1.5 text-sm tabular-nums transition-all",
                          active
                            ? "font-semibold text-white shadow-sm"
                            : "bg-muted text-foreground/80 hover:bg-border",
                        )}
                        style={active ? { background: segmentColor(d) } : undefined}
                      >
                        {formatDuration(d)}
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => setPlan((p) => [...p, { seconds: Math.min(900, (p.at(-1)?.seconds ?? 60) * 2), count: 2 }])}
            disabled={plan.length >= 8}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border py-3 text-sm font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-40"
          >
            <Plus className="h-4 w-4" /> Add a round
          </button>
        </Block>

        {/* ── Subjects ── */}
        <Block step="03" title="Narrow the subject" aside="optional">
          {selected.length > 0 ? (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {selected.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSelected((s) => s.filter((x) => x !== t))}
                  className="dd-rise inline-flex items-center gap-1.5 rounded-full bg-primary py-1.5 pl-3.5 pr-2.5 text-sm font-medium text-primary-foreground"
                >
                  {t} <X className="h-3.5 w-3.5" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSelected([])}
                className="px-2 text-xs font-medium text-muted-foreground underline-offset-4 hover:underline"
              >
                Clear
              </button>
            </div>
          ) : null}
          <label className="relative mb-4 block">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter subjects…"
              className="w-full rounded-full border border-border bg-card py-3 pl-11 pr-4 text-sm outline-none transition-shadow placeholder:text-muted-foreground focus:border-primary focus:ring-4 focus:ring-accent"
            />
          </label>
          <div className="flex max-h-64 flex-wrap gap-2 overflow-y-auto pr-1">
            {visibleTags.map((t) => (
              <button
                key={t.name}
                type="button"
                onClick={() => setSelected((s) => [...s, t.name])}
                className="inline-flex items-baseline gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-sm transition-all hover:-translate-y-0.5 hover:border-foreground"
              >
                {t.name}
                <span className="text-[10px] tabular-nums text-muted-foreground">{t.count}</span>
              </button>
            ))}
            {visibleTags.length === 0 ? <p className="text-sm text-muted-foreground">No subject matches “{query}”.</p> : null}
          </div>
          {selected.length > 1 ? (
            <p className="mt-3 text-xs text-muted-foreground">Poses must match every selected subject.</p>
          ) : null}
        </Block>
      </div>

      {/* ── Summary (sticky on desktop) ── */}
      <aside className="min-w-0 lg:sticky lg:top-24">
        <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-lifted">
          <PreviewFan items={preview?.items ?? []} loading={loadingPreview} />
          <div className="space-y-5 p-6">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Session</p>
                <p className="font-serif text-6xl leading-none tabular-nums">{formatDuration(totals.seconds)}</p>
              </div>
              <div className="text-right text-sm text-muted-foreground">
                <p>
                  <strong className="text-foreground">{totals.poses}</strong> poses
                </p>
                <p className={cn(empty || notEnough ? "text-primary" : undefined)}>
                  {preview ? `${preview.total.toLocaleString("en")} in pool` : "…"}
                </p>
              </div>
            </div>
            <PlanTimeline plan={plan} showLegend />
            {empty ? (
              <p className="rounded-xl bg-accent px-3 py-2 text-xs text-foreground">
                No reference matches these subjects. Remove one to continue.
              </p>
            ) : notEnough ? (
              <p className="rounded-xl bg-accent px-3 py-2 text-xs text-foreground">
                Only {preview?.total} references match. Some will repeat.
              </p>
            ) : null}
            <button
              type="button"
              onClick={start}
              disabled={empty}
              className="group hidden w-full items-center justify-center gap-3 rounded-full bg-primary py-4 text-base font-semibold text-primary-foreground shadow-[0_14px_30px_-10px_hsl(var(--primary))] transition-all hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-40 lg:flex"
            >
              <Play className="h-4 w-4 fill-current transition-transform group-hover:scale-125" /> Start drawing
            </button>
            <p className="hidden text-center text-[11px] text-muted-foreground lg:block">
              Space pause · ← → navigate · F flip · G grid · B values · P skeleton
            </p>
          </div>
        </div>
      </aside>

      {/* ── Mobile start bar ── */}
      <div className="fixed inset-x-3 bottom-[5.75rem] z-40 lg:hidden">
        <button
          type="button"
          onClick={start}
          disabled={empty}
          className="glass mx-auto flex w-full max-w-md items-center justify-between rounded-full border border-border py-2 pl-5 pr-2 shadow-lifted disabled:opacity-50"
        >
          <span className="text-sm">
            <strong className="tabular-nums">{formatDuration(totals.seconds)}</strong>
            <span className="text-muted-foreground"> · {totals.poses} poses</span>
          </span>
          <span className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
            <Play className="h-3.5 w-3.5 fill-current" /> Start
          </span>
        </button>
      </div>
    </div>
  );
}

function Block({
  step,
  title,
  aside,
  children,
}: {
  step: string;
  title: string;
  aside?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-5 flex items-baseline justify-between gap-4 border-b border-border pb-3">
        <h2 className="flex items-baseline gap-3 text-xl font-semibold">
          <span className="font-serif text-2xl text-primary">{step}</span>
          {title}
        </h2>
        {aside ? <span className="text-xs text-muted-foreground">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center rounded-full border border-border bg-background">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, value - 1))}
        aria-label="Fewer poses"
        className="grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-muted"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="w-14 text-center text-sm tabular-nums">
        <strong>{value}</strong> <span className="text-muted-foreground">×</span>
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(50, value + 1))}
        aria-label="More poses"
        className="grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-muted"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** Five cards fanned out like a hand of reference prints. */
function PreviewFan({ items, loading }: { items: PreviewItem[]; loading: boolean }) {
  const slots = Array.from({ length: 5 }, (_, i) => items[i] ?? null);
  return (
    <div className="relative h-48 overflow-hidden bg-muted">
      <div className="absolute inset-0 flex items-end justify-center">
        {slots.map((it, i) => {
          const offset = i - 2;
          return (
            <div
              key={it?.id ?? `s${i}`}
              className={cn(
                "absolute bottom-[-28px] h-44 w-28 overflow-hidden rounded-xl border-4 border-card bg-border shadow-lifted transition-all duration-700",
                loading && "opacity-60",
              )}
              style={{
                transform: `translateX(${offset * 58}px) rotate(${offset * 7}deg) translateY(${Math.abs(offset) * 10}px)`,
                zIndex: 5 - Math.abs(offset),
                transitionDelay: `${i * 50}ms`,
              }}
            >
              {it ? (
                <RefImage src={it.thumbnailUrl} fallbackSrc={it.url} alt="" eager className="h-full w-full object-cover" />
              ) : (
                <div className="dd-skeleton h-full w-full" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
