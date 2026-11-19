"use client";

import { useEffect, useRef } from "react";
import { drawMannequin } from "@/features/pose/lib/draw-mannequin";
import type { MannequinState } from "@/features/pose/lib/mannequin";
import { POSE_PRESETS } from "@/features/pose/lib/pose-presets";

const DIRECTIONS = [0, 45, 90, 135, 180, -135, -90, -45] as const;

export function describeYaw(yaw: number): string {
  const a = Math.abs(yaw);
  if (a <= 22) return "Facing you";
  if (a >= 158) return "From behind";
  const side = yaw > 0 ? "to their left" : "to their right";
  if (a < 68) return `3/4 ${side}`;
  if (a <= 112) return `Profile ${side}`;
  return `3/4 back ${side}`;
}

/**
 * Top-down compass: the viewer is at the bottom. Click a dot to make the
 * figure (or head) face that direction.
 */
export function DirectionPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (yaw: number) => void;
}) {
  const C = 48;
  const R = 34;
  const pos = (yaw: number, r = R) => {
    const a = (yaw * Math.PI) / 180;
    return { x: C + r * Math.sin(a), y: C + r * Math.cos(a) };
  };
  return (
    <div className="flex flex-col items-center">
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
      <svg viewBox="0 0 96 104" className="h-[104px] w-[96px]" role="radiogroup" aria-label={label}>
        <circle cx={C} cy={C} r={R} className="fill-none stroke-border" strokeDasharray="2 3" />
        {/* viewer */}
        <text x={C} y={101} textAnchor="middle" className="fill-muted-foreground text-[8px]">
          you
        </text>
        {/* figure seen from above, nose pointing to `value` */}
        <g transform={`rotate(${-value} ${C} ${C})`}>
          <ellipse cx={C} cy={C} rx={13} ry={5.5} className="fill-muted-foreground/40" />
          <circle cx={C} cy={C} r={6} className="fill-foreground/80" />
          <path d={`M ${C - 3} ${C + 5} L ${C} ${C + 10} L ${C + 3} ${C + 5} Z`} className="fill-amber-500" />
        </g>
        {DIRECTIONS.map((d) => {
          const p = pos(d);
          const active = Math.abs(((value - d + 540) % 360) - 180) < 1;
          return (
            <g
              key={d}
              role="radio"
              aria-checked={active}
              aria-label={describeYaw(d)}
              tabIndex={0}
              className="cursor-pointer outline-none"
              onClick={() => onChange(d)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onChange(d);
                }
              }}
            >
              <title>{describeYaw(d)}</title>
              <circle cx={p.x} cy={p.y} r={9} className="fill-transparent" />
              <circle
                cx={p.x}
                cy={p.y}
                r={active ? 6 : 4}
                className={active ? "fill-primary" : "fill-muted-foreground/50 hover:fill-primary/70"}
              />
            </g>
          );
        })}
      </svg>
      <span className="h-4 text-center text-[10px] leading-4 text-muted-foreground">
        {describeYaw(value)}
      </span>
    </div>
  );
}

function PresetThumb({ state }: { state: MannequinState }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawMannequin(ctx, state, canvas.width, canvas.height, { handles: false });
  }, [state]);
  return <canvas ref={ref} width={80} height={120} className="h-auto w-full rounded" />;
}

const PRESET_STATES = POSE_PRESETS.map((p) => ({ ...p, state: p.build() }));

export function PresetGallery({ onPick }: { onPick: (state: MannequinState) => void }) {
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {PRESET_STATES.map((p) => (
        <button
          key={p.id}
          type="button"
          title={p.label}
          onClick={() => onPick(p.build())}
          className="group overflow-hidden rounded-md border border-border transition-colors hover:border-primary"
        >
          <PresetThumb state={p.state} />
          <span className="block truncate px-0.5 py-0.5 text-[9px] text-muted-foreground group-hover:text-foreground">
            {p.label}
          </span>
        </button>
      ))}
    </div>
  );
}
