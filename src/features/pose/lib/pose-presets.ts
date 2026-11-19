/**
 * Starting poses for the pose-search editor. Coordinates are normalized to the
 * 320×480 editor canvas, subject's LEFT on image right when facing the viewer.
 * Hands and feet are synthesized from the limb directions.
 */
import { LM, POSE_LANDMARK_COUNT } from "./topology";
import type { Pose } from "./types";
import {
  completeExtremities,
  defaultMannequin,
  flipFrontBack,
  type MannequinState,
} from "./mannequin";

type XY = readonly [number, number];

interface PresetSpec {
  head: XY;
  /** Subject's left / right. */
  shoulders: readonly [XY, XY];
  elbows: readonly [XY, XY];
  wrists: readonly [XY, XY];
  hips: readonly [XY, XY];
  knees: readonly [XY, XY];
  ankles: readonly [XY, XY];
  bodyYaw?: number;
  headYaw?: number;
  pitch?: number;
  /** Explicit overrides (e.g. feet when lying down). */
  extra?: Partial<Record<number, XY>>;
}

export interface PosePreset {
  id: string;
  label: string;
  build: () => MannequinState;
}

function fromSpec(spec: PresetSpec): MannequinState {
  let body: Pose = Array.from({ length: POSE_LANDMARK_COUNT }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 1,
  }));
  const set = (i: number, [x, y]: XY) => {
    body[i] = { x, y, z: 0, visibility: 1 };
  };
  set(LM.LEFT_SHOULDER, spec.shoulders[0]);
  set(LM.RIGHT_SHOULDER, spec.shoulders[1]);
  set(LM.LEFT_ELBOW, spec.elbows[0]);
  set(LM.RIGHT_ELBOW, spec.elbows[1]);
  set(LM.LEFT_WRIST, spec.wrists[0]);
  set(LM.RIGHT_WRIST, spec.wrists[1]);
  set(LM.LEFT_HIP, spec.hips[0]);
  set(LM.RIGHT_HIP, spec.hips[1]);
  set(LM.LEFT_KNEE, spec.knees[0]);
  set(LM.RIGHT_KNEE, spec.knees[1]);
  set(LM.LEFT_ANKLE, spec.ankles[0]);
  set(LM.RIGHT_ANKLE, spec.ankles[1]);
  body = completeExtremities(body, spec.bodyYaw ?? 0);
  for (const [k, v] of Object.entries(spec.extra ?? {})) if (v) set(Number(k), v);
  const bodyYaw = spec.bodyYaw ?? 0;
  return {
    body,
    head: {
      x: spec.head[0],
      y: spec.head[1],
      yaw: spec.headYaw ?? bodyYaw,
      pitch: spec.pitch ?? 0,
    },
    bodyYaw,
  };
}

export const POSE_PRESETS: readonly PosePreset[] = [
  { id: "standing", label: "Standing", build: defaultMannequin },
  {
    id: "contrapposto",
    label: "Contrapposto",
    build: () =>
      fromSpec({
        head: [0.51, 0.165],
        shoulders: [[0.6, 0.285], [0.4, 0.26]],
        elbows: [[0.7, 0.39], [0.36, 0.39]],
        wrists: [[0.6, 0.49], [0.35, 0.52]],
        hips: [[0.565, 0.505], [0.445, 0.53]],
        knees: [[0.58, 0.69], [0.445, 0.71]],
        ankles: [[0.545, 0.87], [0.45, 0.89]],
        headYaw: -15,
      }),
  },
  {
    id: "arms-up",
    label: "Arms up",
    build: () =>
      fromSpec({
        head: [0.5, 0.2],
        shoulders: [[0.6, 0.3], [0.4, 0.3]],
        elbows: [[0.67, 0.19], [0.33, 0.19]],
        wrists: [[0.64, 0.07], [0.36, 0.07]],
        hips: [[0.56, 0.54], [0.44, 0.54]],
        knees: [[0.57, 0.72], [0.43, 0.72]],
        ankles: [[0.58, 0.9], [0.42, 0.9]],
        pitch: -20,
      }),
  },
  {
    id: "walking",
    label: "Walking",
    build: () =>
      fromSpec({
        head: [0.52, 0.17],
        shoulders: [[0.51, 0.27], [0.49, 0.27]],
        elbows: [[0.45, 0.4], [0.56, 0.4]],
        wrists: [[0.42, 0.52], [0.62, 0.5]],
        hips: [[0.505, 0.52], [0.495, 0.52]],
        knees: [[0.57, 0.69], [0.46, 0.7]],
        ankles: [[0.62, 0.87], [0.38, 0.85]],
        bodyYaw: 90,
      }),
  },
  {
    id: "chair",
    label: "Sitting (chair)",
    build: () =>
      fromSpec({
        head: [0.46, 0.2],
        shoulders: [[0.46, 0.31], [0.44, 0.31]],
        elbows: [[0.48, 0.44], [0.46, 0.44]],
        wrists: [[0.6, 0.53], [0.58, 0.53]],
        hips: [[0.44, 0.56], [0.42, 0.56]],
        knees: [[0.66, 0.57], [0.63, 0.575]],
        ankles: [[0.65, 0.82], [0.62, 0.82]],
        bodyYaw: 90,
      }),
  },
  {
    id: "floor",
    label: "Sitting (floor)",
    build: () =>
      fromSpec({
        head: [0.4, 0.37],
        shoulders: [[0.39, 0.47], [0.37, 0.47]],
        elbows: [[0.47, 0.59], [0.45, 0.59]],
        wrists: [[0.58, 0.6], [0.56, 0.6]],
        hips: [[0.37, 0.72], [0.35, 0.72]],
        knees: [[0.58, 0.55], [0.56, 0.56]],
        ankles: [[0.67, 0.74], [0.65, 0.745]],
        bodyYaw: 90,
      }),
  },
  {
    id: "kneeling",
    label: "Kneeling",
    build: () =>
      fromSpec({
        head: [0.5, 0.3],
        shoulders: [[0.6, 0.4], [0.4, 0.4]],
        elbows: [[0.65, 0.53], [0.35, 0.53]],
        wrists: [[0.62, 0.65], [0.38, 0.65]],
        hips: [[0.56, 0.64], [0.44, 0.64]],
        knees: [[0.58, 0.85], [0.42, 0.85]],
        ankles: [[0.6, 0.88], [0.4, 0.88]],
      }),
  },
  {
    id: "crouching",
    label: "Crouching",
    build: () =>
      fromSpec({
        head: [0.5, 0.33],
        shoulders: [[0.6, 0.43], [0.4, 0.43]],
        elbows: [[0.63, 0.57], [0.37, 0.57]],
        wrists: [[0.56, 0.68], [0.44, 0.68]],
        hips: [[0.56, 0.66], [0.44, 0.66]],
        knees: [[0.7, 0.6], [0.3, 0.6]],
        ankles: [[0.63, 0.87], [0.37, 0.87]],
        pitch: 15,
      }),
  },
  {
    id: "lying",
    label: "Lying",
    build: () =>
      fromSpec({
        head: [0.12, 0.6],
        shoulders: [[0.23, 0.6], [0.23, 0.62]],
        elbows: [[0.36, 0.63], [0.36, 0.64]],
        wrists: [[0.48, 0.63], [0.48, 0.64]],
        hips: [[0.52, 0.6], [0.52, 0.62]],
        knees: [[0.7, 0.6], [0.7, 0.62]],
        ankles: [[0.87, 0.6], [0.87, 0.62]],
        bodyYaw: 90,
        headYaw: 90,
        extra: {
          [LM.LEFT_HEEL]: [0.885, 0.61],
          [LM.RIGHT_HEEL]: [0.885, 0.63],
          [LM.LEFT_FOOT_INDEX]: [0.9, 0.56],
          [LM.RIGHT_FOOT_INDEX]: [0.9, 0.58],
        },
      }),
  },
  {
    id: "back",
    label: "From behind",
    build: () => flipFrontBack(defaultMannequin()),
  },
];
