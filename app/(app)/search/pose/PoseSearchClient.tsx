"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  FlipHorizontal2,
  Loader2,
  Pencil,
  RotateCcw,
  ScanSearch,
  Search,
  User,
  X,
} from "lucide-react";
import type { ReferenceListItem } from "@/services/references";
import { detectPose } from "@/features/pose/lib/pose-landmarker";
import {
  buildFeatureVector,
  buildLimbMask,
  computeJointAngles,
  type LimbGroup,
} from "@/features/pose/lib/pose-features";
import { drawMannequin } from "@/features/pose/lib/draw-mannequin";
import {
  DRAG_HANDLES,
  MINOR_HANDLES,
  defaultMannequin,
  dragJoint,
  handlePosition,
  mannequinFromDetectedPose,
  mannequinToPose,
  mirrorPose,
  setBodyYaw,
  snap45,
  type MannequinState,
} from "@/features/pose/lib/mannequin";
import type { Pose } from "@/features/pose/lib/types";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { DirectionPicker, PresetGallery } from "./PoseEditorControls";

type SearchTab = "stickman" | "photo" | "text";

const LIMB_OPTIONS: { id: LimbGroup; label: string }[] = [
  { id: "leftArm", label: "Left arm" },
  { id: "rightArm", label: "Right arm" },
  { id: "leftLeg", label: "Left leg" },
  { id: "rightLeg", label: "Right leg" },
  { id: "torso", label: "Torso" },
  { id: "head", label: "Head" },
  { id: "archetype", label: "Whole pose" },
];

const NOD_OPTIONS = [
  { label: "Up", pitch: -30 },
  { label: "Level", pitch: 0 },
  { label: "Down", pitch: 30 },
] as const;

type SearchResult = {
  referenceId: string;
  score: number;
  item: ReferenceListItem | null;
};

interface PoseSearchResponse {
  results: SearchResult[];
}

interface LlmSearchResponse extends PoseSearchResponse {
  parsedFilter: Record<string, string>;
  source: string;
}

/** An image whose detected pose is the current query (a library reference or an uploaded photo). */
interface PoseQuery {
  imageUrl: string;
  title: string;
  pose: Pose;
  width: number;
  height: number;
  referenceId?: string;
}

function mergeByBestScore(results: SearchResult[], excludeId?: string): SearchResult[] {
  const best = new Map<string, SearchResult>();
  for (const r of results) {
    if (r.referenceId === excludeId || !r.item) continue;
    const prev = best.get(r.referenceId);
    if (!prev || r.score > prev.score) best.set(r.referenceId, r);
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, 24);
}

function ResultCard({
  item,
  score,
  onSimilar,
}: {
  item: ReferenceListItem;
  score: number;
  onSimilar: () => void;
}) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">
      <Link href={`/library/${item.id}`} className="block">
        <div className="aspect-[3/4] overflow-hidden bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.thumbnailUrl}
            alt={item.title ?? item.filename}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            loading="lazy"
          />
        </div>
        <div className="p-2.5">
          <p className="line-clamp-1 text-xs font-medium">{item.title ?? item.filename}</p>
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            Match {(score * 100).toFixed(0)}%
          </p>
        </div>
      </Link>
      <button
        type="button"
        onClick={onSimilar}
        title="Find similar poses"
        className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded-full bg-background/90 px-2 py-1 text-[10px] font-medium shadow-sm transition-opacity hover:bg-primary hover:text-primary-foreground sm:opacity-0 sm:group-hover:opacity-100"
      >
        <ScanSearch className="h-3 w-3" />
        Similar
      </button>
    </div>
  );
}

export function PoseSearchClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const refParam = searchParams.get("ref");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tab, setTab] = useState<SearchTab>("stickman");
  const [figure, setFigure] = useState<MannequinState>(() => defaultMannequin());
  const [query, setQuery] = useState<PoseQuery | null>(null);
  const [includeMirrored, setIncludeMirrored] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const [activeLimbs, setActiveLimbs] = useState<Set<LimbGroup>>(
    () => new Set(LIMB_OPTIONS.map((l) => l.id)),
  );
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [textQuery, setTextQuery] = useState("");
  const [parsedFilter, setParsedFilter] = useState<Record<string, string> | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const latestRef = useRef<string | null>(null);

  // --- drawing -------------------------------------------------------------

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawMannequin(ctx, figure, canvas.width, canvas.height, { hover, active: dragging });
  }, [figure, hover, dragging, tab, query]);

  // --- search --------------------------------------------------------------

  const runVectorSearch = useCallback(
    async (targetPose: Pose, excludeId?: string) => {
      setLoading(true);
      setError(null);
      try {
        const limbs = activeLimbs.size === LIMB_OPTIONS.length ? undefined : [...activeLimbs];
        const mask = buildLimbMask(limbs);
        // A mirrored reference is as useful as the original for drawing practice.
        const variants = includeMirrored ? [targetPose, mirrorPose(targetPose)] : [targetPose];
        const responses = await Promise.all(
          variants.map(async (p) => {
            const embedding = buildFeatureVector(computeJointAngles(p), p);
            const res = await fetch("/api/pose/search", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ embedding: [...embedding], mask: [...mask], limit: 25 }),
            });
            if (!res.ok) throw new Error("Search failed");
            return ((await res.json()) as PoseSearchResponse).results;
          }),
        );
        setResults(mergeByBestScore(responses.flat(), excludeId));
        setParsedFilter(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Search failed");
      } finally {
        setLoading(false);
      }
    },
    [activeLimbs, includeMirrored],
  );

  // Live search: the image query when there is one, otherwise the mannequin.
  useEffect(() => {
    if (tab === "text") return;
    // A ?ref= query is still loading: don't let the mannequin results flash in first.
    if (refParam && !query) return;
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const target = query ? query.pose : tab === "stickman" ? mannequinToPose(figure) : null;
    if (!target) return;
    searchTimer.current = setTimeout(
      () => void runVectorSearch(target, query?.referenceId),
      query ? 0 : 350,
    );
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [figure, tab, query, refParam, runVectorSearch]);

  // --- "similar to this reference" (?ref=<id>) --------------------------------

  const setRefParam = useCallback(
    (id: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (id) params.set("ref", id);
      else params.delete("ref");
      const qs = params.toString();
      router.replace((qs ? `${pathname}?${qs}` : pathname) as Route, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  useEffect(() => {
    if (!refParam) {
      setQuery((q) => (q?.referenceId ? null : q));
      return;
    }
    if (query?.referenceId === refParam) return;
    latestRef.current = refParam;
    const stale = () => latestRef.current !== refParam;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/pose/reference/${encodeURIComponent(refParam)}`);
        if (!res.ok) throw new Error("No pose detected for this image yet");
        const data = (await res.json()) as {
          landmarks: Pose;
          width: number | null;
          height: number | null;
          item: ReferenceListItem;
        };
        if (stale()) return;
        setQuery({
          imageUrl: data.item.thumbnailUrl,
          title: data.item.title ?? data.item.filename,
          pose: data.landmarks,
          width: data.width ?? 2,
          height: data.height ?? 3,
          referenceId: refParam,
        });
        setTab((t) => (t === "text" ? "stickman" : t));
      } catch (e) {
        if (!stale()) {
          setError(e instanceof Error ? e.message : "Could not load reference pose");
          setLoading(false);
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the URL
  }, [refParam]);

  const findSimilar = (id: string) => {
    setRefParam(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const clearQuery = () => {
    if (refParam) setRefParam(null);
    setQuery(null);
  };

  const editQueryPose = () => {
    if (!query) return;
    setFigure(mannequinFromDetectedPose(query.pose, query.width, query.height));
    clearQuery();
    setTab("stickman");
  };

  // --- mannequin interaction -------------------------------------------------

  const updateFigure = (fn: (prev: MannequinState) => MannequinState) => {
    if (query || refParam) clearQuery();
    setFigure(fn);
  };

  const canvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
      w: rect.width,
      h: rect.height,
    };
  };

  /** Nearest handle in screen pixels; small hand/foot handles only win when clearly closer. */
  const pickHandle = (x: number, y: number, w: number, h: number): number | null => {
    let best: number | null = null;
    let bestScore = 22;
    for (const idx of DRAG_HANDLES) {
      const p = handlePosition(figure, idx);
      if (!p) continue;
      const d = Math.hypot((p.x - x) * w, (p.y - y) * h) + (MINOR_HANDLES.has(idx) ? 6 : 0);
      if (d < bestScore) {
        bestScore = d;
        best = idx;
      }
    }
    return best;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y, w, h } = canvasPoint(e);
    const best = pickHandle(x, y, w, h);
    if (best != null) {
      e.preventDefault();
      setDragging(best);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y, w, h } = canvasPoint(e);
    if (dragging == null) {
      const hot = pickHandle(x, y, w, h);
      if (hot !== hover) setHover(hot);
      return;
    }
    updateFigure((prev) => dragJoint(prev, dragging, x, y));
  };

  const handlePointerUp = () => setDragging(null);
  const handlePointerLeave = () => {
    setDragging(null);
    setHover(null);
  };

  const setHead = (patch: Partial<MannequinState["head"]>) =>
    updateFigure((prev) => ({ ...prev, head: { ...prev.head, ...patch } }));

  const toggleLimb = (limb: LimbGroup) => {
    setActiveLimbs((prev) => {
      const next = new Set(prev);
      if (next.has(limb)) next.delete(limb);
      else next.add(limb);
      return next;
    });
  };

  // --- photo & text ------------------------------------------------------------

  const handlePhotoUpload = async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = reject;
        img.src = url;
      });
      const result = await detectPose(img);
      const detected = result.landmarks?.[0] as Pose | undefined;
      if (!detected) {
        URL.revokeObjectURL(url);
        throw new Error("No pose detected in image");
      }
      if (query?.referenceId) setRefParam(null);
      setQuery({
        imageUrl: url,
        title: file.name,
        pose: detected,
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
      setLoading(false);
    }
  };

  const handleTextSearch = async () => {
    if (!textQuery.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/pose/search-llm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: textQuery.trim() }),
      });
      if (!res.ok) throw new Error("Search failed");
      const data = (await res.json()) as LlmSearchResponse;
      setResults(data.results.filter((r) => r.item));
      setParsedFilter(data.parsedFilter);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
    } finally {
      setLoading(false);
    }
  };

  // --- render ------------------------------------------------------------------

  return (
    <div className="grid gap-8 lg:grid-cols-[360px_1fr]">
      <div className="space-y-4">
        <div className="flex gap-1 rounded-2xl border border-border bg-muted/40 p-1">
          {(
            [
              { id: "stickman" as const, icon: User, label: "Pose it" },
              { id: "photo" as const, icon: Camera, label: "Photo" },
              { id: "text" as const, icon: Search, label: "Describe" },
            ] as const
          ).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-medium transition-colors ${
                tab === id
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {query && tab !== "text" ? (
          <Card className="flex gap-3 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={query.imageUrl}
              alt={query.title}
              className="h-24 w-20 shrink-0 rounded-xl object-cover"
            />
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Poses similar to
              </p>
              <p className="line-clamp-2 text-sm font-medium">{query.title}</p>
              <div className="mt-auto flex gap-1.5 pt-2">
                <Button type="button" size="sm" className="h-7 flex-1 text-xs" onClick={editQueryPose}>
                  <Pencil className="mr-1 h-3 w-3" />
                  Edit this pose
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2"
                  onClick={clearQuery}
                  aria-label="Clear"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </Card>
        ) : null}

        {tab === "stickman" ? (
          <Card className="space-y-4 p-3">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">1. Start from a pose</p>
              <PresetGallery
                onPick={(s) => {
                  updateFigure(() => s);
                  resultsRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
                }}
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                2. Adjust — drag joints, hands and feet follow
              </p>
              <canvas
                ref={canvasRef}
                width={320}
                height={480}
                className={`mx-auto w-full max-w-[320px] touch-none select-none rounded-2xl ${
                  query ? "opacity-50" : ""
                } ${dragging != null ? "cursor-grabbing" : hover != null ? "cursor-grab" : "cursor-default"}`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerLeave}
              />
              <p className="text-center text-[10px] text-muted-foreground">
                <span className="text-blue-500">Blue</span> = model&apos;s left,{" "}
                <span className="text-red-500">red</span> = right
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">3. Orientation</p>
              <div className="flex items-start justify-around">
                <DirectionPicker
                  label="Body"
                  value={figure.bodyYaw}
                  onChange={(yaw) => updateFigure((prev) => setBodyYaw(prev, yaw))}
                />
                <DirectionPicker
                  label="Head"
                  value={snap45(figure.head.yaw)}
                  onChange={(yaw) => setHead({ yaw })}
                />
              </div>
              <div className="flex items-center justify-center gap-1">
                <span className="mr-1 text-[11px] text-muted-foreground">Head</span>
                {NOD_OPTIONS.map((o) => {
                  const active =
                    o.pitch === 0
                      ? Math.abs(figure.head.pitch) < 15
                      : Math.sign(figure.head.pitch) === Math.sign(o.pitch) &&
                        Math.abs(figure.head.pitch) >= 15;
                  return (
                    <button
                      key={o.label}
                      type="button"
                      onClick={() => setHead({ pitch: o.pitch })}
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] transition-colors ${
                        active
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => updateFigure(() => defaultMannequin())}
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset pose
            </Button>
          </Card>
        ) : null}

        {tab === "photo" ? (
          <Card className="p-4">
            <label className="flex cursor-pointer flex-col items-center gap-3 rounded-2xl border border-dashed border-border p-8 transition-colors hover:border-primary/50 hover:bg-muted/30">
              <Camera className="h-8 w-8 text-muted-foreground" />
              <span className="text-sm font-medium">Upload photo or drawing</span>
              <span className="text-xs text-muted-foreground">Pose will be detected automatically</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handlePhotoUpload(f);
                  e.target.value = "";
                }}
              />
            </label>
          </Card>
        ) : null}

        {tab === "text" ? (
          <Card className="space-y-3 p-4">
            <textarea
              value={textQuery}
              onChange={(e) => setTextQuery(e.target.value)}
              placeholder='e.g. "arms up, sitting", "head down, left leg lifted"'
              className="min-h-[100px] w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleTextSearch();
                }
              }}
            />
            <Button type="button" className="w-full" onClick={() => void handleTextSearch()}>
              Search by description
            </Button>
          </Card>
        ) : null}

        {tab !== "text" ? (
          <Card className="space-y-2.5 p-3">
            <p className="text-xs font-medium text-muted-foreground">Match on</p>
            <div className="flex flex-wrap gap-1.5">
              {LIMB_OPTIONS.map((limb) => (
                <button
                  key={limb.id}
                  type="button"
                  onClick={() => toggleLimb(limb.id)}
                  className={`rounded-full border px-2 py-0.5 text-[10px] transition-colors ${
                    activeLimbs.has(limb.id)
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {limb.label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={includeMirrored}
                onChange={(e) => setIncludeMirrored(e.target.checked)}
                className="accent-primary"
              />
              <FlipHorizontal2 className="h-3.5 w-3.5" />
              Also match mirrored poses
            </label>
          </Card>
        ) : null}

        {parsedFilter && Object.keys(parsedFilter).length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {Object.entries(parsedFilter).map(([k, v]) => (
              <Badge key={k} className="bg-secondary/50 text-[10px] text-foreground">
                {k}: {v}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>

      <div ref={resultsRef} className="min-w-0 space-y-4">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold">Results</h2>
          {loading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {results.length === 0 && !loading ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            No matches yet. Run <code className="rounded bg-muted px-1">npm run pose:detect</code>{" "}
            and <code className="rounded bg-muted px-1">npm run pose:featurize</code> to index the
            library, then search again.
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {results.map((r) =>
              r.item ? (
                <ResultCard
                  key={r.referenceId}
                  item={r.item}
                  score={r.score}
                  onSimilar={() => findSimilar(r.referenceId)}
                />
              ) : null,
            )}
          </div>
        )}
      </div>
    </div>
  );
}
