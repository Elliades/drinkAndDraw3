import { describe, expect, it } from "vitest";
import { healthHttpStatus, rollupHealth } from "./service-health";

describe("rollupHealth", () => {
  it("should be ok when all required checks are ok", () => {
    expect(
      rollupHealth({
        frontend: { status: "ok" },
        backend: { status: "ok" },
        database: { status: "ok", latencyMs: 2 },
        storage: { status: "ok" },
      })
    ).toBe("ok");
  });

  it("should be degraded when database is down but app process is up", () => {
    expect(
      rollupHealth({
        frontend: { status: "ok" },
        backend: { status: "ok" },
        database: { status: "down", detail: "connection refused" },
      })
    ).toBe("degraded");
  });

  it("should be degraded when storage is down", () => {
    expect(
      rollupHealth({
        frontend: { status: "ok" },
        backend: { status: "ok" },
        database: { status: "ok" },
        storage: { status: "down", detail: "mount missing" },
      })
    ).toBe("degraded");
  });

  it("should be down when backend is down", () => {
    expect(
      rollupHealth({
        frontend: { status: "ok" },
        backend: { status: "down" },
        database: { status: "skipped" },
      })
    ).toBe("down");
  });

  it("should ignore skipped checks", () => {
    expect(
      rollupHealth({
        frontend: { status: "ok" },
        backend: { status: "ok" },
        redis: { status: "skipped" },
      })
    ).toBe("ok");
  });
});

describe("healthHttpStatus", () => {
  it("should map ok to 200 and others to 503", () => {
    expect(healthHttpStatus("ok")).toBe(200);
    expect(healthHttpStatus("degraded")).toBe(503);
    expect(healthHttpStatus("down")).toBe(503);
  });
});
