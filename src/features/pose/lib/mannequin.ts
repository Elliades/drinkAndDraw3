/**
 * Editable 2D mannequin for "search by pose".
 *
 * The output is a MediaPipe-compatible 33-landmark `Pose` (same convention as
 * the indexed library: LEFT_* = the subject's left, which appears on the
 * *right* of the image when the subject faces the camera).
 *
 * Editing model:
 * - Body joints use forward kinematics: dragging a joint rotates it around its
 *   parent and carries its sub-chain rigidly (hand follows the wrist, foot
 *   follows the ankle, ...).
 * - The face (eyes, ears, nose, mouth) is never edited point by point; it is
 *   generated from a small 3D head model (center + yaw + pitch, roll follows
 *   the neck). This is what makes the head orientation searchable.
 */
import type { Pose } from "./types";
import { LM, POSE_LANDMARK_COUNT } from "./topology";

export interface HeadState {
  /** Head center, normalized canvas coords. */
  x: number;
  y: number;
  /** Degrees. 0 = facing the viewer, ±90 = profile, ±180 = back of the head. Positive = toward the subject's left. */
  yaw: number;
  /** Degrees. Positive = looking down. */
  pitch: number;
}

export interface MannequinState {
  /** Body landmarks (face landmarks are ignored and regenerated). */
  body: Pose;
  head: HeadState;
  /** Degrees, same convention as head yaw. Drives torso width + front/back (UI state). */
  bodyYaw: number;
}

/** Canvas aspect (width / height) used to keep rotations undistorted. */
export const MANNEQUIN_ASPECT = 320 / 480;

/** Head radius in normalized *height* units. */
export const HEAD_RADIUS = 0.045;

export const FACE_INDICES = [
  LM.NOSE,
  LM.LEFT_EYE_INNER,
  LM.LEFT_EYE,
  LM.LEFT_EYE_OUTER,
  LM.RIGHT_EYE_INNER,
  LM.RIGHT_EYE,
  LM.RIGHT_EYE_OUTER,
  LM.LEFT_EAR,
  LM.RIGHT_EAR,
  LM.MOUTH_LEFT,
  LM.MOUTH_RIGHT,
] as const;

/**
 * Head-local face points, in head-radius units.
 * x: toward the subject's left (image right when facing the viewer),
 * y: down, z: toward the viewer (out of the face).
 */
const FACE_LOCAL: Record<number, readonly [number, number, number]> = {
  [LM.NOSE]: [0, 0.2, 1],
  [LM.LEFT_EYE_INNER]: [0.15, -0.12, 0.92],
  [LM.LEFT_EYE]: [0.35, -0.12, 0.85],
  [LM.LEFT_EYE_OUTER]: [0.55, -0.12, 0.72],
  [LM.RIGHT_EYE_INNER]: [-0.15, -0.12, 0.92],
  [LM.RIGHT_EYE]: [-0.35, -0.12, 0.85],
  [LM.RIGHT_EYE_OUTER]: [-0.55, -0.12, 0.72],
  [LM.LEFT_EAR]: [0.95, 0, -0.1],
  [LM.RIGHT_EAR]: [-0.95, 0, -0.1],
  [LM.MOUTH_LEFT]: [0.25, 0.55, 0.78],
  [LM.MOUTH_RIGHT]: [-0.25, 0.55, 0.78],
};

export interface ProjectedFacePoint {
  index: number;
  x: number;
  y: number;
  /** Depth toward the viewer in head-radius units (>0 = visible side). */
  depth: number;
}

function shoulderMid(body: Pose): { x: number; y: number } {
  const l = body[LM.LEFT_SHOULDER]!;
  const r = body[LM.RIGHT_SHOULDER]!;
  return { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
}

/** In-plane head roll (radians), following the neck direction. */
export function headRoll(state: MannequinState): number {
  const sm = shoulderMid(state.body);
  const dx = (state.head.x - sm.x) * MANNEQUIN_ASPECT;
  const dy = state.head.y - sm.y;
  // 0 when the head is straight above the shoulders.
  return Math.atan2(dx, -dy);
}

export function projectFace(state: MannequinState): ProjectedFacePoint[] {
  const { head } = state;
  const yaw = (head.yaw * Math.PI) / 180;
  const pitch = (head.pitch * Math.PI) / 180;
  const roll = headRoll(state);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);

  return FACE_INDICES.map((index) => {
    const [lx, ly, lz] = FACE_LOCAL[index]!;
    // pitch (around local x)
    const y1 = ly * cp + lz * sp;
    const z1 = -ly * sp + lz * cp;
    // yaw (around vertical)
    const x2 = lx * cy + z1 * sy;
    const z2 = -lx * sy + z1 * cy;
    // roll (in image plane)
    const x3 = x2 * cr - y1 * sr;
    const y3 = x2 * sr + y1 * cr;
    return {
      index,
      x: head.x + (x3 * HEAD_RADIUS) / MANNEQUIN_ASPECT,
      y: head.y + y3 * HEAD_RADIUS,
      depth: z2,
    };
  });
}

/** Full 33-landmark pose (body + generated face) for featurization. */
export function mannequinToPose(state: MannequinState): Pose {
  const pose: Pose = state.body.map((p) => ({ ...p }));
  for (const f of projectFace(state)) {
    pose[f.index] = { x: f.x, y: f.y, z: -f.depth * HEAD_RADIUS, visibility: 1 };
  }
  return pose;
}

// ---------------------------------------------------------------------------
// Kinematic tree
// ---------------------------------------------------------------------------

interface JointSpec {
  /** Rotation pivot; `null` = free translation. */
  pivot: number | null;
  /** Points carried rigidly by this joint. */
  carries: readonly number[];
}

const LEFT_HAND = [LM.LEFT_INDEX, LM.LEFT_PINKY, LM.LEFT_THUMB] as const;
const RIGHT_HAND = [LM.RIGHT_INDEX, LM.RIGHT_PINKY, LM.RIGHT_THUMB] as const;
const LEFT_FOOT = [LM.LEFT_HEEL, LM.LEFT_FOOT_INDEX] as const;
const RIGHT_FOOT = [LM.RIGHT_HEEL, LM.RIGHT_FOOT_INDEX] as const;

export const JOINT_SPECS: Partial<Record<number, JointSpec>> = {
  [LM.LEFT_SHOULDER]: { pivot: null, carries: [LM.LEFT_ELBOW, LM.LEFT_WRIST, ...LEFT_HAND] },
  [LM.RIGHT_SHOULDER]: { pivot: null, carries: [LM.RIGHT_ELBOW, LM.RIGHT_WRIST, ...RIGHT_HAND] },
  [LM.LEFT_ELBOW]: { pivot: LM.LEFT_SHOULDER, carries: [LM.LEFT_WRIST, ...LEFT_HAND] },
  [LM.RIGHT_ELBOW]: { pivot: LM.RIGHT_SHOULDER, carries: [LM.RIGHT_WRIST, ...RIGHT_HAND] },
  [LM.LEFT_WRIST]: { pivot: LM.LEFT_ELBOW, carries: LEFT_HAND },
  [LM.RIGHT_WRIST]: { pivot: LM.RIGHT_ELBOW, carries: RIGHT_HAND },
  [LM.LEFT_INDEX]: { pivot: LM.LEFT_WRIST, carries: [LM.LEFT_PINKY, LM.LEFT_THUMB] },
  [LM.RIGHT_INDEX]: { pivot: LM.RIGHT_WRIST, carries: [LM.RIGHT_PINKY, LM.RIGHT_THUMB] },
  [LM.LEFT_HIP]: { pivot: null, carries: [LM.LEFT_KNEE, LM.LEFT_ANKLE, ...LEFT_FOOT] },
  [LM.RIGHT_HIP]: { pivot: null, carries: [LM.RIGHT_KNEE, LM.RIGHT_ANKLE, ...RIGHT_FOOT] },
  [LM.LEFT_KNEE]: { pivot: LM.LEFT_HIP, carries: [LM.LEFT_ANKLE, ...LEFT_FOOT] },
  [LM.RIGHT_KNEE]: { pivot: LM.RIGHT_HIP, carries: [LM.RIGHT_ANKLE, ...RIGHT_FOOT] },
  [LM.LEFT_ANKLE]: { pivot: LM.LEFT_KNEE, carries: LEFT_FOOT },
  [LM.RIGHT_ANKLE]: { pivot: LM.RIGHT_KNEE, carries: RIGHT_FOOT },
  [LM.LEFT_FOOT_INDEX]: { pivot: LM.LEFT_ANKLE, carries: [LM.LEFT_HEEL] },
  [LM.RIGHT_FOOT_INDEX]: { pivot: LM.RIGHT_ANKLE, carries: [LM.RIGHT_HEEL] },
};

/** Pseudo-index for the head handle. */
export const HEAD_HANDLE = -1;

export const DRAG_HANDLES: readonly number[] = [
  HEAD_HANDLE,
  ...Object.keys(JOINT_SPECS).map(Number),
];

/** Small handles (hands / toes) — drawn smaller, picked with lower priority. */
export const MINOR_HANDLES = new Set<number>([
  LM.LEFT_INDEX,
  LM.RIGHT_INDEX,
  LM.LEFT_FOOT_INDEX,
  LM.RIGHT_FOOT_INDEX,
]);

const clamp01 = (v: number) => Math.max(0.02, Math.min(0.98, v));

/** Drag `joint` to (x, y) in normalized canvas coords, applying FK. */
export function dragJoint(state: MannequinState, joint: number, x: number, y: number): MannequinState {
  x = clamp01(x);
  y = clamp01(y);
  if (joint === HEAD_HANDLE) {
    return { ...state, head: { ...state.head, x, y } };
  }
  const spec = JOINT_SPECS[joint];
  const cur = state.body[joint];
  if (!spec || !cur) return state;

  const A = MANNEQUIN_ASPECT;
  let angle = 0;
  if (spec.pivot != null) {
    const p = state.body[spec.pivot]!;
    const a0 = Math.atan2(cur.y - p.y, (cur.x - p.x) * A);
    const a1 = Math.atan2(y - p.y, (x - p.x) * A);
    angle = a1 - a0;
  }
  const c = Math.cos(angle);
  const s = Math.sin(angle);

  const body = state.body.map((pt) => ({ ...pt }));
  body[joint] = { ...cur, x, y };
  for (const idx of spec.carries) {
    const d = state.body[idx]!;
    const dx = (d.x - cur.x) * A;
    const dy = d.y - cur.y;
    // Clamped so carried points (hands / feet) always stay grabbable on the canvas.
    body[idx] = {
      ...d,
      x: clamp01(x + (dx * c - dy * s) / A),
      y: clamp01(y + (dx * s + dy * c)),
    };
  }

  // Shoulders carry the head along so the neck keeps its shape.
  let head = state.head;
  if (joint === LM.LEFT_SHOULDER || joint === LM.RIGHT_SHOULDER) {
    const before = shoulderMid(state.body);
    const after = shoulderMid(body);
    head = { ...head, x: head.x + (after.x - before.x), y: head.y + (after.y - before.y) };
  }
  return { ...state, body, head };
}

export function handlePosition(state: MannequinState, handle: number): { x: number; y: number } | null {
  if (handle === HEAD_HANDLE) return { x: state.head.x, y: state.head.y };
  const p = state.body[handle];
  return p ? { x: p.x, y: p.y } : null;
}

// ---------------------------------------------------------------------------
// Whole-figure operations
// ---------------------------------------------------------------------------

const LR_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [LM.LEFT_EYE_INNER, LM.RIGHT_EYE_INNER],
  [LM.LEFT_EYE, LM.RIGHT_EYE],
  [LM.LEFT_EYE_OUTER, LM.RIGHT_EYE_OUTER],
  [LM.LEFT_EAR, LM.RIGHT_EAR],
  [LM.MOUTH_LEFT, LM.MOUTH_RIGHT],
  [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER],
  [LM.LEFT_ELBOW, LM.RIGHT_ELBOW],
  [LM.LEFT_WRIST, LM.RIGHT_WRIST],
  [LM.LEFT_PINKY, LM.RIGHT_PINKY],
  [LM.LEFT_INDEX, LM.RIGHT_INDEX],
  [LM.LEFT_THUMB, LM.RIGHT_THUMB],
  [LM.LEFT_HIP, LM.RIGHT_HIP],
  [LM.LEFT_KNEE, LM.RIGHT_KNEE],
  [LM.LEFT_ANKLE, LM.RIGHT_ANKLE],
  [LM.LEFT_HEEL, LM.RIGHT_HEEL],
  [LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX],
];

function swapLeftRight(pose: Pose): Pose {
  const out = pose.map((p) => ({ ...p }));
  for (const [l, r] of LR_PAIRS) {
    const a = out[l];
    out[l] = out[r]!;
    out[r] = a!;
  }
  return out;
}

const wrapDeg = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/** Same silhouette seen from the other side (front ↔ back). */
export function flipFrontBack(state: MannequinState): MannequinState {
  return {
    body: swapLeftRight(state.body),
    head: { ...state.head, yaw: wrapDeg(state.head.yaw + 180) },
    bodyYaw: wrapDeg(state.bodyYaw + 180),
  };
}

/** Body faces the viewer when the subject's left shoulder is on the image right. */
export function isFacingViewer(state: MannequinState): boolean {
  return state.body[LM.LEFT_SHOULDER]!.x >= state.body[LM.RIGHT_SHOULDER]!.x;
}

/** Horizontal mirror of a full landmark pose (as if the photo were flipped). */
export function mirrorPose(pose: Pose): Pose {
  return swapLeftRight(pose.map((p) => ({ ...p, x: 1 - p.x })));
}

export function defaultMannequin(): MannequinState {
  const body: Pose = Array.from({ length: POSE_LANDMARK_COUNT }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 1,
  }));
  const set = (idx: number, x: number, y: number) => {
    body[idx] = { x, y, z: 0, visibility: 1 };
  };
  // Facing the viewer: subject's LEFT is on the image right.
  set(LM.LEFT_SHOULDER, 0.6, 0.27);
  set(LM.RIGHT_SHOULDER, 0.4, 0.27);
  set(LM.LEFT_ELBOW, 0.65, 0.41);
  set(LM.RIGHT_ELBOW, 0.35, 0.41);
  set(LM.LEFT_WRIST, 0.67, 0.54);
  set(LM.RIGHT_WRIST, 0.33, 0.54);
  set(LM.LEFT_INDEX, 0.675, 0.6);
  set(LM.RIGHT_INDEX, 0.325, 0.6);
  set(LM.LEFT_PINKY, 0.69, 0.59);
  set(LM.RIGHT_PINKY, 0.31, 0.59);
  set(LM.LEFT_THUMB, 0.655, 0.58);
  set(LM.RIGHT_THUMB, 0.345, 0.58);
  set(LM.LEFT_HIP, 0.56, 0.52);
  set(LM.RIGHT_HIP, 0.44, 0.52);
  set(LM.LEFT_KNEE, 0.57, 0.7);
  set(LM.RIGHT_KNEE, 0.43, 0.7);
  set(LM.LEFT_ANKLE, 0.58, 0.88);
  set(LM.RIGHT_ANKLE, 0.42, 0.88);
  set(LM.LEFT_HEEL, 0.575, 0.905);
  set(LM.RIGHT_HEEL, 0.425, 0.905);
  set(LM.LEFT_FOOT_INDEX, 0.61, 0.925);
  set(LM.RIGHT_FOOT_INDEX, 0.39, 0.925);

  return { body, head: { x: 0.5, y: 0.17, yaw: 0, pitch: 0 }, bodyYaw: 0 };
}

export function snap45(deg: number): number {
  return wrapDeg(Math.round(deg / 45) * 45);
}

// ---------------------------------------------------------------------------
// Body orientation
// ---------------------------------------------------------------------------

/** Torso half-widths of the frontal default figure (normalized x units). */
const SHOULDER_HALF_WIDTH = 0.1;
const HIP_HALF_WIDTH = 0.06;

/**
 * Turn the body to `yaw` (0 = facing viewer, ±90 profile, 180 back).
 * In 2D this is the torso width shrinking by cos(yaw); crossing the profile
 * swaps left/right (front ↔ back). Limbs are carried with their shoulder/hip.
 * The head turns with the body.
 */
export function setBodyYaw(state: MannequinState, yaw: number): MannequinState {
  yaw = wrapDeg(yaw);
  const cos = Math.cos((yaw * Math.PI) / 180);
  const wantFront = cos >= -1e-6;
  let s = state;
  if (wantFront !== isFacingViewer(s)) s = flipFrontBack(s);
  const f = (cos < -1e-6 ? -1 : 1) * Math.max(0.12, Math.abs(cos));

  const pair = (l: number, r: number, half: number) => {
    const L = s.body[l]!;
    const R = s.body[r]!;
    const mx = (L.x + R.x) / 2;
    s = dragJoint(s, l, mx + half * f, L.y);
    s = dragJoint(s, r, mx - half * f, R.y);
  };
  pair(LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, SHOULDER_HALF_WIDTH);
  pair(LM.LEFT_HIP, LM.RIGHT_HIP, HIP_HALF_WIDTH);
  return { ...s, bodyYaw: yaw, head: { ...s.head, yaw } };
}

// ---------------------------------------------------------------------------
// Hands & feet synthesis (for hand-authored presets)
// ---------------------------------------------------------------------------

function unitAspect(ax: number, ay: number, bx: number, by: number) {
  const dx = (bx - ax) * MANNEQUIN_ASPECT;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  return { dx: dx / len, dy: dy / len, len };
}

const fromAspect = (ox: number, oy: number, dx: number, dy: number) => ({
  x: ox + dx / MANNEQUIN_ASPECT,
  y: oy + dy,
});

function rotate(dx: number, dy: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return { dx: dx * Math.cos(a) - dy * Math.sin(a), dy: dx * Math.sin(a) + dy * Math.cos(a) };
}

/** Place hand (index/pinky/thumb) and foot (heel/toe) points from the limb directions. */
export function completeExtremities(body: Pose, bodyYaw = 0): Pose {
  const out = body.map((p) => ({ ...p }));
  const centerX =
    (out[LM.LEFT_SHOULDER]!.x + out[LM.RIGHT_SHOULDER]!.x + out[LM.LEFT_HIP]!.x + out[LM.RIGHT_HIP]!.x) / 4;
  const set = (i: number, p: { x: number; y: number }) => {
    out[i] = { x: p.x, y: p.y, z: 0, visibility: 1 };
  };

  for (const left of [true, false]) {
    const e = out[left ? LM.LEFT_ELBOW : LM.RIGHT_ELBOW]!;
    const w = out[left ? LM.LEFT_WRIST : LM.RIGHT_WRIST]!;
    const u = unitAspect(e.x, e.y, w.x, w.y);
    const hand = u.len * 0.38;
    // Thumb on the side facing the torso center.
    const toCenter = Math.sign(centerX - w.x) || 1;
    const tSign = Math.sign(-u.dy * toCenter) || 1;
    const pk = rotate(u.dx, u.dy, -18 * tSign);
    const th = rotate(u.dx, u.dy, 40 * tSign);
    set(left ? LM.LEFT_INDEX : LM.RIGHT_INDEX, fromAspect(w.x, w.y, u.dx * hand, u.dy * hand));
    set(left ? LM.LEFT_PINKY : LM.RIGHT_PINKY, fromAspect(w.x, w.y, pk.dx * hand * 0.9, pk.dy * hand * 0.9));
    set(left ? LM.LEFT_THUMB : LM.RIGHT_THUMB, fromAspect(w.x, w.y, th.dx * hand * 0.6, th.dy * hand * 0.6));
  }

  const sinYaw = Math.sin((bodyYaw * Math.PI) / 180);
  const s = Math.abs(sinYaw);
  const fwd = Math.sign(sinYaw);
  const front = out[LM.LEFT_SHOULDER]!.x >= out[LM.RIGHT_SHOULDER]!.x;
  for (const left of [true, false]) {
    const k = out[left ? LM.LEFT_KNEE : LM.RIGHT_KNEE]!;
    const a = out[left ? LM.LEFT_ANKLE : LM.RIGHT_ANKLE]!;
    const u = unitAspect(k.x, k.y, a.x, a.y);
    const foot = Math.max(0.035, u.len * 0.3);
    const outward = (left ? 1 : -1) * (front ? 1 : -1);
    // Front view: toes point at the viewer (short, slightly outward). Profile: toes point forward.
    let tx = u.dx * (1 - 0.85 * s) * 0.6 + fwd * s + outward * (1 - s) * 0.25;
    let ty = u.dy * (1 - 0.85 * s) * 0.6 + 0.05;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const toeLen = foot * (0.45 + 0.55 * s);
    set(left ? LM.LEFT_FOOT_INDEX : LM.RIGHT_FOOT_INDEX, fromAspect(a.x, a.y, tx * toeLen, ty * toeLen));
    set(
      left ? LM.LEFT_HEEL : LM.RIGHT_HEEL,
      fromAspect(a.x, a.y, u.dx * foot * 0.18 - fwd * s * foot * 0.25, u.dy * foot * 0.18),
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// Load a detected pose (image-normalized landmarks) into the editor
// ---------------------------------------------------------------------------

const CANVAS_W = 320;
const CANVAS_H = 480;

/**
 * Fit a detected pose (coords normalized to its image) into the editor canvas,
 * and estimate head + body orientation for the controls.
 */
export function mannequinFromDetectedPose(
  pose: Pose,
  imageWidth: number,
  imageHeight: number,
): MannequinState {
  const px = pose.map((p) => ({ ...p, x: p.x * imageWidth, y: p.y * imageHeight }));
  const visible = px.filter((p, i) => i >= 11 && (p.visibility ?? 1) >= 0.3);
  const pts = visible.length >= 4 ? visible : px;
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const maxY = Math.max(...pts.map((p) => p.y));
  const mid = (a: number, b: number) => ({
    x: (px[a]!.x + px[b]!.x) / 2,
    y: (px[a]!.y + px[b]!.y) / 2,
  });
  const sm = mid(LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER);
  const hm = mid(LM.LEFT_HIP, LM.RIGHT_HIP);
  const torsoPx = Math.hypot(sm.x - hm.x, sm.y - hm.y) || 1;
  // Leave room for the top of the head above the nose.
  const minY = Math.min(...pts.map((p) => p.y), px[LM.NOSE]!.y - torsoPx * 0.3);

  const scale = Math.min(
    (CANVAS_W * 0.84) / Math.max(1, maxX - minX),
    (CANVAS_H * 0.84) / Math.max(1, maxY - minY),
    (CANVAS_H * 0.27) / torsoPx,
  );
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const body: Pose = px.map((p) => ({
    x: clamp01((CANVAS_W / 2 + (p.x - cx) * scale) / CANVAS_W),
    y: clamp01((CANVAS_H / 2 + (p.y - cy) * scale) / CANVAS_H),
    z: 0,
    visibility: 1,
  }));

  // Head center ≈ between the ears (fallback: nose).
  const le = body[LM.LEFT_EAR]!;
  const re = body[LM.RIGHT_EAR]!;
  const nose = body[LM.NOSE]!;
  const earsOk =
    (pose[LM.LEFT_EAR]?.visibility ?? 1) >= 0.2 && (pose[LM.RIGHT_EAR]?.visibility ?? 1) >= 0.2;
  const hx = earsOk ? (le.x + re.x) / 2 : nose.x;
  const hy = earsOk ? (le.y + re.y) / 2 : nose.y;
  const earDx = ((le.x - re.x) * MANNEQUIN_ASPECT) / HEAD_RADIUS / 1.9;
  const noseDx = ((nose.x - hx) * MANNEQUIN_ASPECT) / HEAD_RADIUS;
  const headYaw = earsOk ? (Math.atan2(noseDx, earDx) * 180) / Math.PI : 0;
  const ny = (nose.y - hy) / HEAD_RADIUS - 0.2;
  const pitch =
    Math.abs(headYaw) < 120 ? (Math.asin(Math.max(-0.8, Math.min(0.8, ny))) * 180) / Math.PI : 0;

  // Body yaw from the apparent shoulder width (drives the orientation control only).
  const shW =
    (body[LM.LEFT_SHOULDER]!.x - body[LM.RIGHT_SHOULDER]!.x) / (SHOULDER_HALF_WIDTH * 2);
  const bodyAbs = (Math.acos(Math.max(-1, Math.min(1, shW))) * 180) / Math.PI;

  return {
    body,
    head: { x: hx, y: hy, yaw: Math.round(headYaw), pitch: Math.round(pitch) },
    bodyYaw: snap45((headYaw < 0 ? -1 : 1) * bodyAbs),
  };
}
