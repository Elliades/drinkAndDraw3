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

export async function buildServiceHealth(service: string): Promise<ServiceHealth> {
  const database = await pingDatabase();
  const checks: Record<string, HealthCheck> = {
    frontend: { status: "ok" },
    backend: { status: "ok" },
    database,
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
