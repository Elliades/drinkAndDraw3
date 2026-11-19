"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import {
  ChevronLeft,
  ChevronRight,
  Contrast,
  FlipHorizontal2,
  Grid3x3,
  Keyboard,
  Maximize,
  Pause,
  PersonStanding,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PoseOverlay } from "@/features/pose/components/PoseOverlay";
import type { Pose } from "@/features/pose/lib/types";
import {
  formatClock,
  formatDuration,
  planTotals,
  segmentColor,
  serializePlan,
  type Segment,
} from "@/domain/practice-plan";

interface Ref {
  id: string;
  title: string | null;
  filename: string;
  folderPath: string;
  url: string;
  thumbnailUrl: string;
  width: number | null;
  height: number | null;
  tags: string[];
}

interface Entry {
  ref: Ref;
  seconds: number;
  segment: number;
}

type Phase = "loading" | "interlude" | "running" | "paused" | "done" | "error";

const INTERLUDE_MS = 3500;

export function SessionPlayer({
  plan,
  tags,
  firstRef,
}: {
  plan: Segment[];
  tags: string[];
  /** Reference to draw first (from a "Draw this pose" button); the rest comes from the library. */
  firstRef?: Ref | null;
}) {
  const [queue, setQueue] = useState<Entry[]>([]);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>("loading");
  const [, setTick] = useState(0);
  const [runKey, setRunKey] = useState(0);

  const [flip, setFlip] = useState(false);
  const [grid, setGrid] = useState(false);
  const [values, setValues] = useState(false);
  const [sound, setSound] = useState(true);
  const [help, setHelp] = useState(false);
  const [chrome, setChrome] = useState(true);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [skeleton, setSkeleton] = useState(false);
  const [poseState, setPoseState] = useState<{ url: string; status: "loading" | "ready" | "none"; pose?: Pose } | null>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);

  const endsAt = useRef(0);
  const remaining = useRef(0);
  const drawnMs = useRef(0);
  const maxSeen = useRef(0);
  const lastBeep = useRef(-1);
  const audio = useRef<AudioContext | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointer = useRef<{ x: number; y: number; t: number } | null>(null);
  /** Unused references from the draw, swapped in when a file fails to load. */
  const spares = useRef<Ref[]>([]);

  const totals = planTotals(plan);
  const current = queue[idx];
  const imageReady = !!current && loadedSrc === current.ref.url;
  const imageReadyRef = useRef(imageReady);
  imageReadyRef.current = imageReady;

  // ── Load the pool once per run: one random, non-repeating draw from the library.
  useEffect(() => {
    let cancelled = false;
    setPhase("loading");
    const params = new URLSearchParams({
      sort: "random",
      seed: `${Date.now()}`,
      pageSize: String(Math.min(100, totals.poses + 8)),
    });
    tags.forEach((t) => params.append("tag", t));
    fetch(`/api/library/references?${params}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { items: Ref[] }) => {
        if (cancelled) return;
        const pool = firstRef ? [firstRef, ...d.items.filter((it) => it.id !== firstRef.id)] : d.items;
        if (!pool.length) {
          setPhase("error");
          return;
        }
        const entries: Entry[] = [];
        let k = 0;
        plan.forEach((s, segment) => {
          for (let i = 0; i < s.count; i++) entries.push({ ref: pool[k++ % pool.length]!, seconds: s.seconds, segment });
        });
        spares.current = pool.slice(Math.min(k, pool.length));
        setQueue(entries);
        setIdx(0);
        drawnMs.current = 0;
        maxSeen.current = 0;
        remaining.current = entries[0]!.seconds * 1000;
        endsAt.current = performance.now() + INTERLUDE_MS;
        setPhase("interlude");
      })
      .catch(() => !cancelled && setPhase("error"));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  // ── Audio cues (tiny synthesized blips, no assets).
  const beep = useCallback(
    (freq: number, ms = 90, gain = 0.06) => {
      if (!sound) return;
      try {
        audio.current ??= new AudioContext();
        const ctx = audio.current;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.frequency.value = freq;
        osc.type = "sine";
        g.gain.setValueAtTime(gain, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ms / 1000);
        osc.connect(g).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + ms / 1000);
      } catch {
        /* audio unavailable */
      }
    },
    [sound],
  );

  const goTo = useCallback(
    (target: number) => {
      if (!queue.length || target < 0) return;
      if (target >= queue.length) {
        setPhase("done");
        beep(523, 160);
        setTimeout(() => beep(784, 260), 140);
        return;
      }
      const prevSegment = queue[idx]?.segment;
      remaining.current = queue[target]!.seconds * 1000;
      lastBeep.current = -1;
      maxSeen.current = Math.max(maxSeen.current, target);
      setIdx(target);
      if (target > idx && queue[target]!.segment !== prevSegment) {
        endsAt.current = performance.now() + INTERLUDE_MS;
        setPhase("interlude");
      } else if (phase === "paused") {
        // stay paused on the new pose
      } else {
        endsAt.current = performance.now() + remaining.current;
        setPhase("running");
      }
    },
    [beep, idx, phase, queue],
  );

  const next = useCallback(() => {
    if (phase === "interlude") {
      endsAt.current = performance.now() + remaining.current;
      setPhase("running");
      return;
    }
    goTo(idx + 1);
  }, [goTo, idx, phase]);

  const prev = useCallback(() => goTo(idx - 1), [goTo, idx]);

  const togglePause = useCallback(() => {
    if (phase === "running") {
      remaining.current = Math.max(0, endsAt.current - performance.now());
      setPhase("paused");
    } else if (phase === "paused") {
      endsAt.current = performance.now() + remaining.current;
      setPhase("running");
    }
  }, [phase]);

  // ── Clock.
  useEffect(() => {
    if (phase !== "running" && phase !== "interlude") return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      if (phase === "running" && !imageReadyRef.current) {
        // The clock only starts once the pose is actually on screen.
        endsAt.current += now - last;
      } else if (phase === "running") {
        drawnMs.current += now - last;
        const rem = endsAt.current - now;
        const sec = Math.ceil(rem / 1000);
        if (sec <= 3 && sec >= 1 && sec !== lastBeep.current) {
          lastBeep.current = sec;
          beep(660, 70, 0.04);
        }
        if (rem <= 0) {
          beep(880, 140);
          goTo(idx + 1);
        }
      } else if (now >= endsAt.current) {
        endsAt.current = now + remaining.current;
        setPhase("running");
        beep(880, 120);
      }
      last = now;
      setTick((t) => t + 1);
    }, 100);
    return () => clearInterval(id);
  }, [beep, goTo, idx, phase]);

  // Pause automatically when the tab is hidden.
  useEffect(() => {
    // Debounced, so a quick tab flick does not interrupt the pose.
    let t: ReturnType<typeof setTimeout> | undefined;
    const onVis = () => {
      clearTimeout(t);
      if (document.hidden && phase === "running") t = setTimeout(() => document.hidden && togglePause(), 1500);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [phase, togglePause]);

  // Once the current pose is on screen, preload the next two originals.
  useEffect(() => {
    if (!imageReady) return;
    for (const e of queue.slice(idx + 1, idx + 3)) {
      const img = new Image();
      img.src = e.ref.url;
    }
  }, [idx, imageReady, queue]);

  // Pose skeleton: detect lazily (MediaPipe loads only the first time it is asked for).
  const poseRequested = useRef<string | null>(null);
  useEffect(() => {
    if (!skeleton || !imageReady || !imgEl || !current) return;
    const url = current.ref.url;
    if (poseRequested.current === url) return;
    poseRequested.current = url;
    setPoseState({ url, status: "loading" });
    import("@/features/pose/lib/pose-landmarker")
      .then(({ detectPose }) => detectPose(imgEl))
      .then((res) => {
        const pose = res.landmarks?.[0] as Pose | undefined;
        // Results for a pose we already moved past are simply ignored at render time (url mismatch).
        setPoseState({ url, status: pose?.length ? "ready" : "none", pose });
      })
      .catch(() => setPoseState({ url, status: "none" }));
  }, [skeleton, imageReady, imgEl, current]);
  const poseForCurrent = poseState && current && poseState.url === current.ref.url ? poseState : null;

  // ── Auto-hiding chrome.
  const poke = useCallback(() => {
    setChrome(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChrome(false), 2600);
  }, []);
  useEffect(() => {
    poke();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [poke]);
  const chromeVisible = chrome || phase !== "running";

  // ── Keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      poke();
      switch (e.key) {
        case " ":
          e.preventDefault();
          togglePause();
          break;
        case "ArrowRight":
          next();
          break;
        case "ArrowLeft":
          prev();
          break;
        case "f":
        case "F":
          setFlip((v) => !v);
          break;
        case "g":
        case "G":
          setGrid((v) => !v);
          break;
        case "b":
        case "B":
          setValues((v) => !v);
          break;
        case "p":
        case "P":
          setSkeleton((v) => !v);
          break;
        case "m":
        case "M":
          setSound((v) => !v);
          break;
        case "?":
          setHelp((v) => !v);
          break;
        case "Escape":
          if (help) setHelp(false);
          else if (phase !== "done") setPhase("done");
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [help, next, phase, poke, prev, togglePause]);

  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  };

  // ── Derived display values.
  const poseMs = (current?.seconds ?? 1) * 1000;
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  const remMs =
    phase === "running" ? Math.max(0, endsAt.current - now) : phase === "interlude" ? remaining.current : remaining.current;
  const progress = 1 - remMs / poseMs;
  const secLeft = Math.ceil(remMs / 1000);
  const urgent = phase === "running" && secLeft <= Math.min(10, Math.max(3, (current?.seconds ?? 0) * 0.15));
  const interludeLeft = Math.max(0, Math.ceil((endsAt.current - now) / 1000));
  const segColor = segmentColor(current?.seconds ?? 30);

  const segmentStart = useMemo(() => {
    const starts: number[] = [];
    let k = 0;
    plan.forEach((s) => {
      starts.push(k);
      k += s.count;
    });
    return starts;
  }, [plan]);

  if (phase === "error") {
    return (
      <Shell>
        <div className="m-auto max-w-sm space-y-5 p-6 text-center">
          <p className="font-serif text-4xl">Nothing to draw.</p>
          <p className="text-sm text-white/60">No reference matches {tags.length ? `“${tags.join(" + ")}”` : "this session"}.</p>
          <Link href="/practice" className="inline-flex rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black">
            Change the setup
          </Link>
        </div>
      </Shell>
    );
  }

  if (phase === "done") {
    return (
      <Recap
        entries={queue.slice(0, maxSeen.current + 1)}
        drawnMs={drawnMs.current}
        plan={plan}
        tags={tags}
        onAgain={() => setRunKey((k) => k + 1)}
      />
    );
  }

  return (
    <Shell onPointerMove={poke}>
      {/* Story-style progress: one tick per pose. */}
      <div
        className="dd-chrome absolute inset-x-0 top-0 z-20 flex gap-[3px] px-3 pt-3 md:px-5"
        data-hidden={!chromeVisible}
        data-edge="top"
      >
        {queue.map((e, i) => (
          <div key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full"
              style={{
                width: `${i < idx ? 100 : i === idx ? Math.min(100, progress * 100) : 0}%`,
                background: i <= idx ? segmentColor(e.seconds) : undefined,
                transition: i === idx ? "width 100ms linear" : undefined,
              }}
            />
          </div>
        ))}
      </div>

      {/* Top bar */}
      <div
        className="dd-chrome absolute inset-x-0 top-5 z-20 flex items-center justify-between px-3 md:px-5"
        data-hidden={!chromeVisible}
        data-edge="top"
      >
        <button
          type="button"
          onClick={() => setPhase("done")}
          className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-2 text-sm font-medium backdrop-blur-md transition-colors hover:bg-white/20"
        >
          <X className="h-4 w-4" /> End
        </button>
        <div className="text-center text-xs text-white/70">
          {current ? (
            <>
              <span className="font-semibold text-white">Round {current.segment + 1}</span>
              <span> / {plan.length} · </span>
              <span className="tabular-nums">
                pose {idx - segmentStart[current.segment]! + 1} of {plan[current.segment]!.count}
              </span>
            </>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => setHelp(true)}
          aria-label="Keyboard shortcuts"
          className="hidden h-9 w-9 place-items-center rounded-full bg-white/10 backdrop-blur-md transition-colors hover:bg-white/20 md:grid"
        >
          <Keyboard className="h-4 w-4" />
        </button>
        <span className="w-9 md:hidden" />
      </div>

      {/* Stage */}
      <div
        className="absolute inset-0 flex touch-pan-y items-center justify-center px-2 pb-28 pt-16 md:px-16 md:pb-28 md:pt-16"
        onPointerDown={(e) => {
          pointer.current = { x: e.clientX, y: e.clientY, t: Date.now() };
        }}
        onPointerUp={(e) => {
          const p = pointer.current;
          pointer.current = null;
          if (!p) return;
          const dx = e.clientX - p.x;
          const dy = e.clientY - p.y;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
            if (dx < 0) next();
            else prev();
          } else if (e.pointerType !== "mouse" && Date.now() - p.t < 300) {
            if (chrome) setChrome(false);
            else poke();
          }
        }}
      >
        {current ? (
          <div
            key={idx}
            className={cn(
              "dd-stage-img relative max-h-full max-w-full transition-transform duration-500",
              !imageReady && "min-h-[40vh] min-w-[min(60vw,24rem)]",
            )}
            style={{ transform: flip ? "scaleX(-1)" : undefined }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={setImgEl}
              src={current.ref.url}
              alt={current.ref.title ?? current.ref.filename}
              draggable={false}
              onLoad={() => setLoadedSrc(current.ref.url)}
              onError={() => {
                // Missing file: swap in a spare from the same draw, or move on.
                const spare = spares.current.shift();
                if (spare) setQueue((q) => q.map((e, i) => (i === idx ? { ...e, ref: spare } : e)));
                else goTo(idx + 1);
              }}
              className={cn(
                "block max-h-[calc(100dvh-11rem)] max-w-full select-none rounded-md object-contain shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] transition-[filter,opacity] duration-500",
                imageReady ? "opacity-100" : "absolute inset-0 opacity-0",
              )}
              style={{ filter: values ? "grayscale(1) contrast(1.15)" : undefined }}
            />
            {!imageReady ? (
              <div className="absolute inset-0 grid place-items-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white/80" />
              </div>
            ) : null}
            {grid ? <GridOverlay /> : null}
            {skeleton && poseForCurrent?.status === "ready" ? (
              <PoseOverlay target={imgEl} pose={poseForCurrent.pose} mode="stick" />
            ) : null}
            {skeleton && poseForCurrent && poseForCurrent.status !== "ready" ? (
              <span className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-white/80 backdrop-blur">
                {poseForCurrent.status === "loading" ? "Finding the pose…" : "No pose found"}
              </span>
            ) : null}
          </div>
        ) : (
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/15 border-t-primary" />
        )}
      </div>

      {/* Interlude card between rounds */}
      {phase === "interlude" && current ? (
        <div className="absolute inset-0 z-30 grid place-items-center bg-black/70 backdrop-blur-xl" onClick={next}>
          <div className="dd-rise space-y-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.25em]" style={{ color: segColor }}>
              {current.segment === 0 && idx === 0 ? "Get ready" : `Round ${current.segment + 1}`}
            </p>
            <p className="font-serif text-6xl md:text-8xl">
              {plan[current.segment]!.count} × {formatDuration(current.seconds)}
            </p>
            <p className="font-serif text-[7rem] leading-none tabular-nums text-white/90 md:text-[10rem]" key={interludeLeft}>
              <span className="dd-rise inline-block">{interludeLeft || "Go"}</span>
            </p>
            <p className="text-xs text-white/50">Tap or press → to start now</p>
          </div>
        </div>
      ) : null}

      {/* Paused veil */}
      {phase === "paused" ? (
        <button
          type="button"
          onClick={togglePause}
          className="absolute inset-0 z-10 grid place-items-center bg-black/55 backdrop-blur-md"
          aria-label="Resume"
        >
          <span className="dd-rise flex flex-col items-center gap-3">
            <span className="grid h-20 w-20 place-items-center rounded-full bg-white text-black">
              <Play className="ml-1 h-8 w-8 fill-current" />
            </span>
            <span className="text-sm text-white/70">Paused · press space</span>
          </span>
        </button>
      ) : null}

      {/* Bottom dock */}
      <div
        className="dd-chrome absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:p-5"
        data-hidden={!chromeVisible}
        data-edge="bottom"
      >
        {/* Meta */}
        <div className="hidden min-w-0 max-w-[30%] text-xs text-white/50 md:block">
          <p className="truncate text-white/80">{current?.ref.title ?? current?.ref.filename}</p>
          <p className="truncate">{current?.ref.folderPath}</p>
        </div>

        {/* Transport */}
        <div className="mx-auto flex items-center gap-1 rounded-full bg-white/10 p-1.5 backdrop-blur-xl md:mx-0">
          <DockButton label="Previous (←)" onClick={prev} disabled={idx === 0}>
            <ChevronLeft className="h-5 w-5" />
          </DockButton>
          <button
            type="button"
            onClick={togglePause}
            aria-label={phase === "paused" ? "Resume" : "Pause"}
            className="grid h-12 w-12 place-items-center rounded-full bg-white text-black transition-transform active:scale-90"
          >
            {phase === "paused" ? <Play className="ml-0.5 h-5 w-5 fill-current" /> : <Pause className="h-5 w-5 fill-current" />}
          </button>
          <DockButton label="Next (→)" onClick={next}>
            <ChevronRight className="h-5 w-5" />
          </DockButton>
          <span className="mx-1 h-6 w-px bg-white/15" />
          <DockButton label="Mirror (F)" active={flip} onClick={() => setFlip((v) => !v)}>
            <FlipHorizontal2 className="h-4 w-4" />
          </DockButton>
          <DockButton label="Pose skeleton (P)" active={skeleton} onClick={() => setSkeleton((v) => !v)}>
            <PersonStanding className="h-4 w-4" />
          </DockButton>
          <DockButton label="Grid (G)" active={grid} onClick={() => setGrid((v) => !v)}>
            <Grid3x3 className="h-4 w-4" />
          </DockButton>
          <DockButton label="Values (B)" active={values} onClick={() => setValues((v) => !v)}>
            <Contrast className="h-4 w-4" />
          </DockButton>
          <DockButton label="Sound (M)" active={sound} onClick={() => setSound((v) => !v)} className="hidden sm:grid">
            {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </DockButton>
          <DockButton label="Full screen" onClick={fullscreen} className="hidden sm:grid">
            <Maximize className="h-4 w-4" />
          </DockButton>
        </div>

        <span className="hidden w-[30%] md:block" />
      </div>

      {/* Timer ring: always visible, it's the one thing you glance at. */}
      <div className="pointer-events-none absolute bottom-[5.5rem] right-3 z-20 md:bottom-6 md:right-6">
        <TimerRing progress={phase === "interlude" ? 0 : progress} label={formatClock(secLeft)} color={segColor} urgent={urgent} />
      </div>

      {help ? <HelpSheet onClose={() => setHelp(false)} /> : null}
    </Shell>
  );
}

function Shell({ children, onPointerMove }: { children: React.ReactNode; onPointerMove?: () => void }) {
  return (
    <div
      onPointerMove={onPointerMove}
      className="fixed inset-0 z-[70] flex overflow-hidden bg-[#0e0d0c] text-white"
      style={{ backgroundImage: "radial-gradient(ellipse at 50% 40%, #1d1a17 0%, #0e0d0c 70%)" }}
    >
      {children}
    </div>
  );
}

function DockButton({
  label,
  onClick,
  active,
  disabled,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "grid h-10 w-10 place-items-center rounded-full transition-all active:scale-90 disabled:opacity-30",
        active ? "bg-primary text-primary-foreground" : "text-white/80 hover:bg-white/15 hover:text-white",
        className,
      )}
    >
      {children}
    </button>
  );
}

function TimerRing({ progress, label, color, urgent }: { progress: number; label: string; color: string; urgent: boolean }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="dd-timer relative h-[84px] w-[84px] rounded-full bg-black/40 backdrop-blur-xl" data-urgent={urgent}>
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="5" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          stroke={urgent ? "#ff4d2e" : color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * Math.min(1, Math.max(0, progress))}
          style={{ transition: "stroke-dashoffset 100ms linear, stroke 300ms" }}
        />
      </svg>
      <span
        className={cn(
          "absolute inset-0 grid place-items-center text-lg font-semibold tabular-nums",
          urgent && "text-[#ff4d2e]",
        )}
      >
        {label}
      </span>
    </div>
  );
}

function GridOverlay() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 90 90" aria-hidden>
      {[30, 60].map((v) => (
        <g key={v}>
          <line x1={v} y1="0" x2={v} y2="90" stroke="rgba(255,90,50,0.75)" strokeWidth="0.25" />
          <line x1="0" y1={v} x2="90" y2={v} stroke="rgba(255,90,50,0.75)" strokeWidth="0.25" />
        </g>
      ))}
      <line x1="45" y1="0" x2="45" y2="90" stroke="rgba(255,255,255,0.35)" strokeWidth="0.2" strokeDasharray="1 1" />
      <line x1="0" y1="45" x2="90" y2="45" stroke="rgba(255,255,255,0.35)" strokeWidth="0.2" strokeDasharray="1 1" />
    </svg>
  );
}

function HelpSheet({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [
    ["Space", "Pause / resume"],
    ["→  /  ←", "Next / previous pose"],
    ["F", "Mirror the pose"],
    ["G", "Thirds grid"],
    ["B", "Values (black & white)"],
    ["P", "Pose skeleton"],
    ["M", "Sound cues"],
    ["Esc", "End session"],
  ];
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="dd-rise w-[min(92vw,380px)] rounded-3xl bg-[#1b1916] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <p className="font-serif mb-4 text-3xl">Shortcuts</p>
        <dl className="space-y-2.5 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between">
              <dt className="text-white/60">{v}</dt>
              <dd>
                <kbd className="rounded-md border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-xs">{k}</kbd>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 text-xs text-white/40">On touch screens: swipe to change pose, tap to show controls.</p>
      </div>
    </div>
  );
}

function Recap({
  entries,
  drawnMs,
  plan,
  tags,
  onAgain,
}: {
  entries: Entry[];
  drawnMs: number;
  plan: Segment[];
  tags: string[];
  onAgain: () => void;
}) {
  const minutes = Math.max(0, Math.round(drawnMs / 60000));
  const seconds = Math.round(drawnMs / 1000);
  const tweak = new URLSearchParams({ plan: serializePlan(plan) });
  if (tags.length) tweak.set("tags", tags.join(","));

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-background">
      <div className="mx-auto max-w-5xl px-4 py-12 md:px-6 md:py-20">
        <p className="dd-rise text-xs font-semibold uppercase tracking-[0.2em] text-primary">Session complete</p>
        <h1 className="font-serif dd-rise mt-3 text-6xl leading-[0.95] md:text-8xl" style={{ ["--d" as string]: 1 }}>
          {entries.length ? (
            <>
              Nice work.
              <br />
              <span className="italic text-muted-foreground">Pens down.</span>
            </>
          ) : (
            "See you soon."
          )}
        </h1>

        <div className="dd-rise mt-10 grid grid-cols-3 gap-3 md:max-w-xl" style={{ ["--d" as string]: 2 }}>
          <Stat value={String(entries.length)} label="poses" />
          <Stat value={seconds < 60 ? `${seconds}s` : `${minutes}m`} label="drawing" />
          <Stat value={String(new Set(entries.map((e) => e.segment)).size)} label="rounds" />
        </div>

        <div className="dd-rise mt-8 flex flex-wrap gap-3" style={{ ["--d" as string]: 3 }}>
          <button
            type="button"
            onClick={onAgain}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-[0_14px_30px_-10px_hsl(var(--primary))] transition-transform hover:-translate-y-0.5"
          >
            <RotateCcw className="h-4 w-4" /> Same again, new poses
          </button>
          <Link
            href={`/practice?${tweak}` as Route}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold transition-colors hover:border-foreground"
          >
            <SlidersHorizontal className="h-4 w-4" /> Tweak session
          </Link>
          <Link href="/" className="inline-flex items-center px-4 py-3 text-sm font-medium text-muted-foreground hover:text-foreground">
            Home
          </Link>
        </div>

        {entries.length ? (
          <>
            <h2 className="mt-16 mb-5 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Contact sheet</h2>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
              {entries.map((e, i) => (
                <Link
                  key={`${e.ref.id}-${i}`}
                  href={`/library/${e.ref.id}` as Route}
                  className="dd-rise group relative aspect-[3/4] overflow-hidden rounded-xl bg-muted"
                  style={{ ["--d" as string]: Math.min(i, 20) * 0.5 + 3 }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={e.ref.thumbnailUrl}
                    onError={(ev) => {
                      const img = ev.currentTarget;
                      if (img.src !== new URL(e.ref.url, location.href).href) img.src = e.ref.url;
                    }}
                    alt={e.ref.title ?? e.ref.filename}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <span
                    className="absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-white"
                    style={{ background: segmentColor(e.seconds) }}
                  >
                    {formatDuration(e.seconds)}
                  </span>
                </Link>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="font-serif text-4xl leading-none tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
