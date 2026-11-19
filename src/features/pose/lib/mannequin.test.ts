import { describe, expect, it } from "vitest";
import { computeJointAngles } from "./pose-features";
import {
  MANNEQUIN_ASPECT,
  defaultMannequin,
  dragJoint,
  flipFrontBack,
  isFacingViewer,
  mannequinFromDetectedPose,
  mannequinToPose,
  mirrorPose,
  setBodyYaw,
} from "./mannequin";
import { POSE_PRESETS } from "./pose-presets";
import { LM } from "./topology";
import type { Pose } from "./types";

const dist = (p: Pose, a: number, b: number) =>
  Math.hypot((p[a]!.x - p[b]!.x) * MANNEQUIN_ASPECT, p[a]!.y - p[b]!.y);

describe("mannequin", () => {
  it("default figure faces the viewer (MediaPipe convention)", () => {
    const m = defaultMannequin();
    const pose = mannequinToPose(m);
    expect(isFacingViewer(m)).toBe(true);
    expect(pose[LM.LEFT_SHOULDER]!.x).toBeGreaterThan(pose[LM.RIGHT_SHOULDER]!.x);
    expect(pose[LM.LEFT_EAR]!.x).toBeGreaterThan(pose[LM.RIGHT_EAR]!.x);
    // No stray landmark left at the canvas center (hands / feet are placed).
    for (const i of [LM.LEFT_INDEX, LM.RIGHT_PINKY, LM.LEFT_HEEL, LM.RIGHT_FOOT_INDEX]) {
      expect(Math.abs(pose[i]!.x - 0.5) + Math.abs(pose[i]!.y - 0.5)).toBeGreaterThan(0.05);
    }
  });

  it("head yaw changes the head-turn feature", () => {
    const m = defaultMannequin();
    const front = computeJointAngles(mannequinToPose(m)).headTurn!;
    const back = computeJointAngles(
      mannequinToPose({ ...m, head: { ...m.head, yaw: 180 } }),
    ).headTurn!;
    const profile = computeJointAngles(
      mannequinToPose({ ...m, head: { ...m.head, yaw: 90 } }),
    ).headTurn!;
    expect(front).toBeCloseTo(-90, 0);
    expect(back).toBeCloseTo(90, 0);
    expect(Math.abs(profile - front)).toBeGreaterThan(45);
  });

  it("dragging the elbow carries the forearm and hand rigidly", () => {
    const m = defaultMannequin();
    const before = mannequinToPose(m);
    const after = mannequinToPose(dragJoint(m, LM.LEFT_ELBOW, 0.74, 0.33));
    expect(dist(after, LM.LEFT_ELBOW, LM.LEFT_WRIST)).toBeCloseTo(
      dist(before, LM.LEFT_ELBOW, LM.LEFT_WRIST),
      5,
    );
    expect(dist(after, LM.LEFT_WRIST, LM.LEFT_INDEX)).toBeCloseTo(
      dist(before, LM.LEFT_WRIST, LM.LEFT_INDEX),
      5,
    );
    // Elbow angle is preserved by the rotation around the shoulder.
    const a0 = computeJointAngles(before).leftElbowBend!;
    const a1 = computeJointAngles(after).leftElbowBend!;
    expect(Math.abs(a1 - a0)).toBeLessThan(15);
  });

  it("flip front/back swaps sides and turns the head around", () => {
    const m = flipFrontBack(defaultMannequin());
    expect(isFacingViewer(m)).toBe(false);
    expect(Math.abs(m.head.yaw)).toBe(180);
  });

  it("body orientation narrows the torso and flips front/back", () => {
    const m = defaultMannequin();
    const w = (s: typeof m) => s.body[LM.LEFT_SHOULDER]!.x - s.body[LM.RIGHT_SHOULDER]!.x;
    const threeQuarter = setBodyYaw(m, 45);
    expect(w(threeQuarter)).toBeGreaterThan(0);
    expect(w(threeQuarter)).toBeLessThan(w(m));
    expect(threeQuarter.head.yaw).toBe(45);
    const back = setBodyYaw(m, 180);
    expect(isFacingViewer(back)).toBe(false);
    // Arms stay attached to their shoulder.
    expect(
      dist(mannequinToPose(back), LM.LEFT_SHOULDER, LM.LEFT_ELBOW),
    ).toBeCloseTo(dist(mannequinToPose(m), LM.LEFT_SHOULDER, LM.LEFT_ELBOW), 3);
  });

  it("loads a detected pose and recovers the head direction", () => {
    for (const yaw of [0, 90, -90, 180]) {
      const m = defaultMannequin();
      const pose = mannequinToPose({ ...m, head: { ...m.head, yaw } });
      const loaded = mannequinFromDetectedPose(pose, 320, 480);
      const diff = Math.abs(((loaded.head.yaw - yaw + 540) % 360) - 180);
      expect(diff).toBeLessThan(25);
    }
  });

  it("all presets produce a complete, in-canvas figure", () => {
    for (const preset of POSE_PRESETS) {
      const pose = mannequinToPose(preset.build());
      for (const p of pose) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(1);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(1);
      }
      expect(computeJointAngles(pose).leftElbowBend).toBeDefined();
    }
  });

  it("mirroring keeps the subject's handedness consistent", () => {
    const pose = mannequinToPose(defaultMannequin());
    const mirrored = mirrorPose(pose);
    expect(mirrored[LM.LEFT_SHOULDER]!.x).toBeGreaterThan(mirrored[LM.RIGHT_SHOULDER]!.x);
  });
});
