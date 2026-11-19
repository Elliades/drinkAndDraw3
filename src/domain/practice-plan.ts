/**
 * A session plan is a list of segments: N poses held for S seconds each.
 * Serialized in the URL as `plan=30x10,60x5` (seconds x count).
 */
export interface Segment {
  seconds: number;
  count: number;
}

export interface Program {
  id: string;
  name: string;
  blurb: string;
  plan: Segment[];
}

export const PROGRAMS: Program[] = [
  {
    id: "warmup",
    name: "Warm-up",
    blurb: "Ten fast gestures to loosen the wrist.",
    plan: [{ seconds: 30, count: 10 }],
  },
  {
    id: "class",
    name: "Life class",
    blurb: "The classic atelier ramp, from gesture to study.",
    plan: [
      { seconds: 30, count: 10 },
      { seconds: 60, count: 5 },
      { seconds: 120, count: 3 },
      { seconds: 300, count: 2 },
    ],
  },
  {
    id: "studies",
    name: "Studies",
    blurb: "Two minutes each: proportion and structure.",
    plan: [{ seconds: 120, count: 6 }],
  },
  {
    id: "long",
    name: "Long pose",
    blurb: "Two ten-minute poses for value and finish.",
    plan: [{ seconds: 600, count: 2 }],
  },
];

export function serializePlan(plan: Segment[]): string {
  return plan.map((s) => `${s.seconds}x${s.count}`).join(",");
}

export function parsePlan(raw: string | undefined | null): Segment[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => {
      const [s, c] = part.split("x");
      const seconds = Math.max(5, Math.min(3600, Number.parseInt(s ?? "", 10) || 0));
      const count = Math.max(1, Math.min(100, Number.parseInt(c ?? "", 10) || 0));
      return { seconds, count };
    })
    .filter((s) => Number.isFinite(s.seconds) && s.seconds >= 5 && s.count >= 1)
    .slice(0, 12);
}

export function planTotals(plan: Segment[]) {
  const poses = plan.reduce((n, s) => n + s.count, 0);
  const seconds = plan.reduce((n, s) => n + s.count * s.seconds, 0);
  return { poses, seconds };
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m < 60) return s ? `${m}m ${s}s` : `${m} min`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60 ? `${m % 60}m` : ""}`.trim();
}

export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Hue per pose length so timelines read at a glance (short = warm, long = cool). */
export function segmentColor(seconds: number): string {
  if (seconds <= 30) return "hsl(var(--primary))";
  if (seconds <= 60) return "#e8913a";
  if (seconds <= 120) return "#c9a227";
  if (seconds <= 300) return "#5f8f6e";
  return "#4a6fa5";
}
