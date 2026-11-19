"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

export interface CarouselItem {
  id: string;
  title: string | null;
  filename: string;
  thumbnailUrl: string;
  width: number | null;
  height: number | null;
}

interface DraggableCarouselProps {
  items: CarouselItem[];
  heightClass: string;
  /** Auto-scroll speed in px/second. Positive = left, negative = right. */
  speed: number;
}

/**
 * Auto-scrolling, infinitely looping strip that can be dragged (mouse/touch/pen)
 * or scrolled with the wheel/trackpad. Auto-scroll pauses on hover and while dragging.
 */
export function DraggableCarousel({ items, heightClass, speed }: DraggableCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const state = useRef({
    pointerId: -1,
    startX: 0,
    startScroll: 0,
    dragging: false,
    moved: false,
    hover: false,
    resumeAt: 0,
  });

  const doubled = [...items, ...items];

  // Keep scrollLeft within the first copy so the loop is seamless.
  const wrap = (el: HTMLDivElement) => {
    const half = el.scrollWidth / 2;
    if (half <= 0) return;
    if (el.scrollLeft >= half) el.scrollLeft -= half;
    else if (el.scrollLeft < 1) el.scrollLeft += half;
  };

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Start mid-way so scrolling backwards / dragging right has room.
    el.scrollLeft = el.scrollWidth / 4;

    let raf = 0;
    let last = performance.now();
    let carry = 0;
    const tick = (now: number) => {
      const dt = Math.min(now - last, 64) / 1000;
      last = now;
      const s = state.current;
      if (!s.dragging && !s.hover && now >= s.resumeAt) {
        // scrollLeft can be rounded by the browser, so accumulate sub-pixel movement.
        carry += speed * dt;
        const whole = Math.trunc(carry);
        if (whole !== 0) {
          el.scrollLeft += whole;
          carry -= whole;
        }
      }
      wrap(el);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speed, items]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const el = scrollerRef.current;
    if (!el) return;
    const s = state.current;
    s.pointerId = e.pointerId;
    s.startX = e.clientX;
    s.startScroll = el.scrollLeft;
    s.dragging = true;
    s.moved = false;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = state.current;
    const el = scrollerRef.current;
    if (!el || !s.dragging || e.pointerId !== s.pointerId) return;
    const dx = e.clientX - s.startX;
    if (!s.moved && Math.abs(dx) > 5) {
      s.moved = true;
      el.setPointerCapture(e.pointerId);
    }
    if (s.moved) {
      el.scrollLeft = s.startScroll - dx;
      wrap(el);
      // Re-anchor after a wrap so the drag stays continuous.
      s.startScroll = el.scrollLeft + dx;
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = state.current;
    if (e.pointerId !== s.pointerId) return;
    s.dragging = false;
    s.pointerId = -1;
    s.resumeAt = performance.now() + 1500;
    const el = scrollerRef.current;
    if (el?.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
  };

  return (
    <div
      ref={scrollerRef}
      className={`${heightClass} cursor-grab select-none overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)] active:cursor-grabbing`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") state.current.hover = true;
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") state.current.hover = false;
      }}
      onTouchStart={() => {
        state.current.resumeAt = performance.now() + 3000;
      }}
      onWheel={() => {
        state.current.resumeAt = performance.now() + 1500;
      }}
      // Swallow the click that ends a drag so it doesn't open an image.
      onClickCapture={(e) => {
        if (state.current.moved) {
          e.preventDefault();
          e.stopPropagation();
          state.current.moved = false;
        }
      }}
    >
      <div className="flex h-full w-max gap-3">
        {doubled.map((item, i) => (
          <Link
            key={`${item.id}-${i}`}
            href={`/library/${item.id}`}
            draggable={false}
            className="group relative h-full shrink-0 overflow-hidden rounded-xl border border-border bg-muted shadow-sm transition-shadow hover:shadow-lg"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.thumbnailUrl}
              alt={item.title ?? item.filename}
              draggable={false}
              className="h-full w-auto object-cover transition-transform duration-300 group-hover:scale-[1.04]"
              width={item.width ?? undefined}
              height={item.height ?? undefined}
              style={
                item.width && item.height ? { aspectRatio: `${item.width}/${item.height}` } : undefined
              }
              loading="lazy"
            />
            <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/60 via-transparent to-transparent p-2.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
              <p className="line-clamp-2 text-xs font-medium leading-tight text-white">
                {item.title ?? item.filename}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
