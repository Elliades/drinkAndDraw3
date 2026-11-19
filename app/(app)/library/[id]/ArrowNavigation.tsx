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
    "inline-flex h-9 items-center gap-1 rounded-md border border-border px-3 text-sm font-medium hover:bg-secondary";
  return (
    <div className="flex items-center justify-between gap-2">
      {prevId ? (
        <Link href={`/library/${prevId}`} className={cls} aria-label="Previous image">
          <ChevronLeft className="h-4 w-4" /> Previous
        </Link>
      ) : (
        <span />
      )}
      {nextId ? (
        <Link href={`/library/${nextId}`} className={cls} aria-label="Next image">
          Next <ChevronRight className="h-4 w-4" />
        </Link>
      ) : null}
    </div>
  );
}
