"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface ArrowNavigationProps {
  prevId: string | null;
  nextId: string | null;
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/** ← / → keys (and visible buttons) to move to the previous / next library image. */
export function ArrowNavigation({ prevId, nextId }: ArrowNavigationProps) {
  const router = useRouter();

  useEffect(() => {
    if (prevId) router.prefetch(`/library/${prevId}`);
    if (nextId) router.prefetch(`/library/${nextId}`);
  }, [router, prevId, nextId]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (isTypingTarget(e.target)) return;
      if (e.key === "ArrowLeft" && prevId) router.push(`/library/${prevId}`);
      else if (e.key === "ArrowRight" && nextId) router.push(`/library/${nextId}`);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, prevId, nextId]);

  if (!prevId && !nextId) return null;
  const cls =
    "grid h-10 w-10 place-items-center rounded-full border border-border bg-card transition-all hover:-translate-y-0.5 hover:border-foreground/60";
  const off = "grid h-10 w-10 place-items-center rounded-full border border-border opacity-30";
  return (
    <div className="flex items-center gap-2">
      {prevId ? (
        <Link href={`/library/${prevId}`} className={cls} aria-label="Previous image" title="Previous (←)">
          <ChevronLeft className="h-4 w-4" />
        </Link>
      ) : (
        <span className={off} aria-hidden>
          <ChevronLeft className="h-4 w-4" />
        </span>
      )}
      {nextId ? (
        <Link href={`/library/${nextId}`} className={cls} aria-label="Next image" title="Next (→)">
          <ChevronRight className="h-4 w-4" />
        </Link>
      ) : (
        <span className={off} aria-hidden>
          <ChevronRight className="h-4 w-4" />
        </span>
      )}
    </div>
  );
}
