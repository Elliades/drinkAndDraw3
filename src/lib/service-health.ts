import { access } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import path from "node:path";
import { prisma } from "@/db/client";

export type CheckStatus = "ok" | "down" | "skipped";

export interface HealthCheck {
  status: CheckStatus;
  latencyMs?: number;
  detail?: string;
}

export type HealthStatus = "ok" | "degraded" | "down";

export interface ServiceHealth {
  status: HealthStatus;
  service: string;
  timestamp: string;
  uptime: number;
  checks: Record<string, HealthCheck>;
}

/** Roll up check map → overall status. `skipped` checks are ignored. */
export function rollupHealth(checks: Record<string, HealthCheck>): HealthStatus {
  if (checks.frontend?.status === "down" || checks.backend?.status === "down") {
    return "down";
  }
  const required = Object.values(checks).filter((c) => c.status !== "skipped");
  if (required.some((c) => c.status === "down")) return "degraded";
  return "ok";
}

export async function pingDatabase(): Promise<HealthCheck> {
  const started = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { status: "ok", latencyMs: Date.now() - started };
  } catch (err) {
    return {
      status: "down",
      latencyMs: Date.now() - started,
      detail: err instanceof Error ? err.message : "database unreachable",
    };
  }
}

/** Pose library mount — without it practice/search degrade badly. */
export async function pingStorage(): Promise<HealthCheck> {
  const started = Date.now();
  const raw =
    process.env.LOCAL_IMAGE_DIR?.trim() ||
    process.env.MODEL_VIVANT_DIR?.trim() ||
    "./sample-images";
  const dir = path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
  try {
    await access(dir, fsConstants.R_OK);
    return { status: "ok", latencyMs: Date.now() - started, detail: dir };
  } catch (err) {
    return {
      status: "down",
      latencyMs: Date.now() - started,
      detail: err instanceof Error ? `${dir}: ${err.message}` : `${dir}: unreadable`,
    };
  }
}

export async function buildServiceHealth(service: string): Promise<ServiceHealth> {
  const [database, storage] = await Promise.all([pingDatabase(), pingStorage()]);
  const checks: Record<string, HealthCheck> = {
    frontend: { status: "ok" },
    backend: { status: "ok" },
    database,
    storage,
  };
  return {
    status: rollupHealth(checks),
    service,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks,
  };
}

export function healthHttpStatus(status: HealthStatus): number {
  return status === "ok" ? 200 : 503;
}
