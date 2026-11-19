import { LM } from "./topology";
import {
  DRAG_HANDLES,
  HEAD_RADIUS,
  MANNEQUIN_ASPECT,
  MINOR_HANDLES,
  handlePosition,
  headRoll,
  isFacingViewer,
  projectFace,
  type MannequinState,
} from "./mannequin";

const LEFT = { fill: "#3b82f6", dark: "#1e3a8a" };
const RIGHT = { fill: "#ef4444", dark: "#7f1d1d" };
const BODY = "#cbd5e1";
const BODY_DARK = "#64748b";

interface Opts {
  hover?: number | null;
  active?: number | null;
  /** Draw drag handles (default true). */
  handles?: boolean;
}

export function drawMannequin(
  ctx: CanvasRenderingContext2D,
  state: MannequinState,
  width: number,
  height: number,
  opts: Opts = {},
): void {
  const b = state.body;
  const P = (i: number) => ({ x: b[i]!.x * width, y: b[i]!.y * height });
  const unit = height * 0.01;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const limb = (a: number, c: number, w: number, color: string) => {
    const pa = P(a);
    const pc = P(c);
    ctx.strokeStyle = color;
    ctx.lineWidth = w * unit;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pc.x, pc.y);
    ctx.stroke();
  };

  const polygon = (idx: number[], color: string) => {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2 * unit;
    ctx.beginPath();
    idx.forEach((i, k) => {
      const p = P(i);
      if (k === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  const leg = (side: "L" | "R") => {
    const c = side === "L" ? LEFT : RIGHT;
    const H = side === "L" ? LM.LEFT_HIP : LM.RIGHT_HIP;
    const K = side === "L" ? LM.LEFT_KNEE : LM.RIGHT_KNEE;
    const A = side === "L" ? LM.LEFT_ANKLE : LM.RIGHT_ANKLE;
    const He = side === "L" ? LM.LEFT_HEEL : LM.RIGHT_HEEL;
    const T = side === "L" ? LM.LEFT_FOOT_INDEX : LM.RIGHT_FOOT_INDEX;
    limb(H, K, 3.6, c.fill);
    limb(K, A, 2.9, c.fill);
    polygon([A, He, T], c.dark);
    limb(A, T, 1.6, c.fill);
  };

  const arm = (side: "L" | "R") => {
    const c = side === "L" ? LEFT : RIGHT;
    const S = side === "L" ? LM.LEFT_SHOULDER : LM.RIGHT_SHOULDER;
    const E = side === "L" ? LM.LEFT_ELBOW : LM.RIGHT_ELBOW;
    const W = side === "L" ? LM.LEFT_WRIST : LM.RIGHT_WRIST;
    const I = side === "L" ? LM.LEFT_INDEX : LM.RIGHT_INDEX;
    const Pk = side === "L" ? LM.LEFT_PINKY : LM.RIGHT_PINKY;
    const Th = side === "L" ? LM.LEFT_THUMB : LM.RIGHT_THUMB;
    limb(S, E, 2.6, c.fill);
    limb(E, W, 2.1, c.fill);
    polygon([W, Pk, I], c.dark);
    limb(W, I, 1.4, c.fill);
    limb(W, Th, 0.9, c.fill);
  };

  // Legs, then torso, then arms on top.
  leg("R");
  leg("L");

  const facing = isFacingViewer(state);
  polygon(
    [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.RIGHT_HIP, LM.LEFT_HIP],
    facing ? BODY : BODY_DARK,
  );

  // Neck
  const sm = {
    x: ((b[LM.LEFT_SHOULDER]!.x + b[LM.RIGHT_SHOULDER]!.x) / 2) * width,
    y: ((b[LM.LEFT_SHOULDER]!.y + b[LM.RIGHT_SHOULDER]!.y) / 2) * height,
  };
  const hc = { x: state.head.x * width, y: state.head.y * height };
  ctx.strokeStyle = facing ? BODY : BODY_DARK;
  ctx.lineWidth = 2.2 * unit;
  ctx.beginPath();
  ctx.moveTo(sm.x, sm.y);
  ctx.lineTo(hc.x, hc.y);
  ctx.stroke();

  arm("R");
  arm("L");

  drawHead(ctx, state, width, height);

  // Handles
  for (const h of opts.handles === false ? [] : DRAG_HANDLES) {
    const pos = handlePosition(state, h);
    if (!pos) continue;
    const minor = MINOR_HANDLES.has(h);
    const isHot = opts.active === h || opts.hover === h;
    const r = (minor ? 0.75 : 1.1) * unit * (isHot ? 1.5 : 1);
    ctx.beginPath();
    ctx.arc(pos.x * width, pos.y * height, r, 0, Math.PI * 2);
    ctx.fillStyle = isHot ? "#facc15" : "#f8fafc";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#0f172a";
    ctx.stroke();
  }

  ctx.restore();
}

function drawHead(
  ctx: CanvasRenderingContext2D,
  state: MannequinState,
  width: number,
  height: number,
) {
  const rx = (HEAD_RADIUS / MANNEQUIN_ASPECT) * width;
  const ry = HEAD_RADIUS * height * 1.12;
  const cx = state.head.x * width;
  const cy = state.head.y * height;
  const roll = headRoll(state);
  const face = projectFace(state);
  const fp = new Map(face.map((f) => [f.index, f]));
  const px = (i: number) => ({ x: fp.get(i)!.x * width, y: fp.get(i)!.y * height, d: fp.get(i)!.depth });

  const nose = px(LM.NOSE);
  const faceToward = nose.d > 0;

  // Skull
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#e2e8f0";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#0f172a";
  ctx.stroke();
  ctx.restore();

  // Back-of-head "hair": the hemisphere opposite the face direction.
  // Its boundary (great circle) projects to an ellipse of half-width rx*|cos(yaw)|.
  const yaw = (state.head.yaw * Math.PI) / 180;
  const k = Math.cos(yaw);
  const h = Math.sin(yaw) >= 0 ? -1 : 1; // side of the skull away from the face
  const innerBulge = k >= 0 ? h : -h;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, -Math.PI / 2, Math.PI / 2, h < 0);
  ctx.ellipse(0, 0, rx * Math.abs(k), ry, 0, Math.PI / 2, -Math.PI / 2, innerBulge > 0);
  ctx.closePath();
  ctx.fillStyle = "#475569";
  ctx.fill();
  ctx.restore();

  // Ears
  for (const e of [LM.LEFT_EAR, LM.RIGHT_EAR]) {
    const p = px(e);
    if (p.d < -0.4) continue;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx * 0.18, ry * 0.26, roll, 0, Math.PI * 2);
    ctx.fillStyle = e === LM.LEFT_EAR ? LEFT.fill : RIGHT.fill;
    ctx.fill();
  }

  if (!faceToward) return;

  // Eyes
  for (const e of [LM.LEFT_EYE, LM.RIGHT_EYE]) {
    const p = px(e);
    if (p.d <= 0.05) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1.5, rx * 0.12), 0, Math.PI * 2);
    ctx.fillStyle = "#0f172a";
    ctx.fill();
  }

  // Mouth
  const ml = px(LM.MOUTH_LEFT);
  const mr = px(LM.MOUTH_RIGHT);
  if (ml.d > 0 || mr.d > 0) {
    ctx.beginPath();
    ctx.moveTo(ml.x, ml.y);
    ctx.lineTo(mr.x, mr.y);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Nose marker: shows where the face points.
  {
    ctx.beginPath();
    ctx.arc(nose.x, nose.y, Math.max(2, rx * 0.14), 0, Math.PI * 2);
    ctx.fillStyle = "#f59e0b";
    ctx.fill();
  }
}
