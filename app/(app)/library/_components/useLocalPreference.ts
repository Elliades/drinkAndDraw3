"use client";

import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const memory = new Map<string, string>();

function read(key: string): string | null {
  const mem = memory.get(key);
  if (mem !== undefined) return mem;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/**
 * Small per-viewer preference persisted in localStorage, shared live between components.
 * Server render and first client render use `fallback`.
 */
export function useLocalPreference<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): [T, (value: T) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  const value = raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
  const set = useCallback(
    (next: T) => {
      memory.set(key, next);
      try {
        window.localStorage.setItem(key, next);
      } catch {
        /* storage unavailable: the in-memory value still applies */
      }
      for (const l of listeners) l();
    },
    [key],
  );
  return [value, set];
}

export type GridDensity = "compact" | "cozy" | "large";
export const GRID_DENSITIES: readonly GridDensity[] = ["compact", "cozy", "large"];

export function useGridDensity() {
  return useLocalPreference<GridDensity>("library.density", GRID_DENSITIES, "cozy");
}
