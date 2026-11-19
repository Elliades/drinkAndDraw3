"use client";

import Link from "next/link";
import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { ReferenceListItem } from "@/services/references";
import { useGridDensity, type GridDensity } from "./useLocalPreference";

/** Target width (px) of a single-span tile per density. */
const TARGET_WIDTH: Record<GridDensity, number> = { compact: 140, cozy: 200, large: 290 };
const GAP: Record<GridDensity, number> = { compact: 6, cozy: 10, large: 14 };
/** Extreme panoramas / strips are cropped so a single tile never dominates. */
const MIN_RATIO = 0.5;
const MAX_RATIO = 2;
/** Featured (double-width) tiles crop very tall images a little so they stay a sane height. */
const BIG_MIN_RATIO = 0.72;
/** How many items a featured tile may wait for a spot before it falls back to a normal tile. */
const MAX_WAIT = 6;

type Sized = Pick<ReferenceListItem, "id" | "width" | "height">;

export function tileRatio(item: Pick<ReferenceListItem, "width" | "height">): number {
  if (!item.width || !item.height) return 3 / 4;
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, item.width / item.height));
}

function hash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000;
}

/** Stable per-image choice of which tiles are featured (landscapes more often). */
export function isFeatured(item: Sized, columns: number): boolean {
  if (columns < 2) return false;
  const landscape = tileRatio(item) > 1.1;
  const perMille = (landscape ? 320 : 150) / (columns === 2 ? 2.5 : 1);
  return hash(item.id) < perMille;
}

export interface Placement {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  featured: boolean;
}

export interface MosaicLayout {
  placements: Placement[];
  height: number;
}

/**
 * Mixed-size mosaic: most tiles take one column, some "featured" ones take two.
 * Placement is online (each item only depends on the ones before it), so appending a
 * page never moves what is already laid out. To avoid holes next to a featured tile,
 * it only goes where two neighbouring columns are nearly level, and the last tile of
 * the shorter column is stretched (slightly more cropped) to close the difference.
 *
 * Featured items still waiting for a spot are held back unless `complete` is set.
 */
export function layoutMosaic(
  items: readonly Sized[],
  opts: { width: number; columns: number; gap: number; complete: boolean },
): MosaicLayout {
  const { width, columns, gap } = opts;
  const colW = (width - gap * (columns - 1)) / columns;
  const tolerance = colW * 0.3;
  const heights = new Array<number>(columns).fill(0);
  const last: (Placement | null)[] = new Array<Placement | null>(columns).fill(null);
  const placements: Placement[] = [];

  const placeSingle = (item: Sized) => {
    let c = 0;
    for (let i = 1; i < columns; i++) if (heights[i]! < heights[c]! - 0.5) c = i;
    const p: Placement = {
      id: item.id,
      x: c * (colW + gap),
      y: heights[c]!,
      w: colW,
      h: colW / tileRatio(item),
      featured: false,
    };
    heights[c] = p.y + p.h + gap;
    last[c] = p;
    placements.push(p);
  };

  const tryFeatured = (item: Sized): boolean => {
    const floor = Math.min(...heights);
    let best = -1;
    let bestTop = Infinity;
    for (let c = 0; c < columns - 1; c++) {
      const a = heights[c]!;
      const b = heights[c + 1]!;
      if (Math.abs(a - b) > tolerance) continue;
      // The column that gets stretched must end with a normal tile (a featured one spans two).
      const shorter = a < b ? c : c + 1;
      if (a !== b && (!last[shorter] || last[shorter]!.featured)) continue;
      const top = Math.max(a, b);
      if (top - floor > colW * 0.8) continue;
      if (top < bestTop - 0.5) {
        best = c;
        bestTop = top;
      }
    }
    if (best < 0) return false;
    for (const c of [best, best + 1]) {
      const diff = bestTop - heights[c]!;
      if (diff > 0) last[c]!.h += diff;
      heights[c] = bestTop;
    }
    const w = colW * 2 + gap;
    const p: Placement = {
      id: item.id,
      x: best * (colW + gap),
      y: bestTop,
      w,
      h: w / Math.max(BIG_MIN_RATIO, tileRatio(item)),
      featured: true,
    };
    heights[best] = heights[best + 1] = p.y + p.h + gap;
    last[best] = last[best + 1] = p;
    placements.push(p);
    return true;
  };

  let waiting: { item: Sized; waited: number }[] = [];
  const drainWaiting = () => {
    waiting = waiting.filter((w) => {
      if (tryFeatured(w.item)) return false;
      if (++w.waited > MAX_WAIT) {
        placeSingle(w.item);
        return false;
      }
      return true;
    });
  };

  for (const item of items) {
    drainWaiting();
    if (!isFeatured(item, columns)) placeSingle(item);
    else if (!tryFeatured(item)) waiting.push({ item, waited: 0 });
  }
  if (opts.complete) {
    for (const w of waiting) if (!tryFeatured(w.item)) placeSingle(w.item);
  }

  return { placements, height: Math.max(0, Math.max(...heights) - gap) };
}

function useContainerWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0]!.contentRect.width);
      setWidth((prev) => (prev === w ? prev : w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

interface MasonryGridProps {
  items: readonly ReferenceListItem[];
  /** Every page is loaded: featured tiles still waiting for a spot are placed anyway. */
  complete?: boolean;
  /** Overrides the viewer's saved density. */
  density?: GridDensity;
  className?: string;
}

export function MasonryGrid({ items, complete = true, density: densityProp, className }: MasonryGridProps) {
  const [savedDensity] = useGridDensity();
  const density = densityProp ?? savedDensity;
  const [ref, width] = useContainerWidth();
  const gap = GAP[density];
  const columns =
    width === null ? 0 : Math.max(2, Math.round((width + gap) / (TARGET_WIDTH[density] + gap)));
  const layout = useMemo(
    () => (width && columns > 0 ? layoutMosaic(items, { width, columns, gap, complete }) : null),
    [items, width, columns, gap, complete],
  );
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  return (
    <div ref={ref} className={cn("relative w-full", className)} style={{ height: layout ? layout.height : "100vh" }}>
      {layout?.placements.map((p) => (
        <ReferenceTile
          key={p.id}
          item={byId.get(p.id)!}
          density={p.featured && density === "compact" ? "cozy" : density}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: p.w,
            height: p.h,
            transform: `translate(${p.x}px, ${p.y}px)`,
          }}
        />
      ))}
    </div>
  );
}

export const ReferenceTile = memo(function ReferenceTile({
  item,
  density = "cozy",
  style,
}: {
  item: ReferenceListItem;
  density?: GridDensity;
  /** Explicit box (mosaic); defaults to the image's own aspect ratio. */
  style?: CSSProperties;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  // Fall back to the original once if the WebP thumbnail is missing.
  const [src, setSrc] = useState(item.thumbnailUrl);
  const title = item.title ?? item.filename;
  const folderLeaf = item.folderPath ? item.folderPath.split("/").slice(-1)[0] : "";

  return (
    <Link
      href={`/library/${item.id}`}
      title={title}
      className={cn(
        "group relative block overflow-hidden bg-muted shadow-soft outline-none ring-primary ring-offset-2 ring-offset-background transition-shadow hover:shadow-lifted focus-visible:ring-2 [content-visibility:auto]",
        density === "compact" ? "rounded-lg" : "rounded-2xl",
      )}
      style={style ?? { aspectRatio: tileRatio(item) }}
    >
      {!failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={title}
          width={item.width ?? undefined}
          height={item.height ?? undefined}
          loading="lazy"
          decoding="async"
          draggable={false}
          ref={(img) => {
            // Cached images can finish before hydration attaches onLoad.
            if (img?.complete && img.naturalWidth > 0 && !loaded) setLoaded(true);
          }}
          onLoad={() => setLoaded(true)}
          onError={() => {
            if (src !== item.url) setSrc(item.url);
            else setFailed(true);
          }}
          className={cn(
            "absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out group-hover:scale-[1.04]",
            loaded ? "opacity-100" : "opacity-0",
          )}
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center p-2 text-center text-[10px] text-muted-foreground">
          {title}
        </span>
      )}
      {density !== "compact" ? (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-1 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2.5 pb-2 pt-8 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          <span className="block truncate text-xs font-medium text-white">{title}</span>
          {folderLeaf ? <span className="block truncate text-[10px] text-white/70">{folderLeaf}</span> : null}
        </span>
      ) : null}
    </Link>
  );
});
