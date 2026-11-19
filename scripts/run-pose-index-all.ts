/**
 * Run pose:detect + pose:featurize in resumable batches until the queue is empty.
 *
 * Prerequisites: Next dev server with /internal/pose-harness (see pose-detect.ts).
 *
 * Usage:
 *   npm run dev -- -p 3001
 *   npx tsx scripts/run-pose-index-all.ts --base-url http://localhost:3001
 *   npx tsx scripts/run-pose-index-all.ts --base-url http://localhost:3001 --prefix "Daily Sketching Female - Best of 2025"
 */

import { config as loadDotenv } from "dotenv";
loadDotenv({ path: ".env.local", override: true });

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { logger } from "../src/lib/logger";

const repoRoot = path.resolve(path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));

function parseArgs(argv: string[]) {
  let baseUrl = "http://localhost:3000";
  let batch = 150;
  let prefix: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--base-url") baseUrl = argv[++i] ?? baseUrl;
    else if (a === "--batch") batch = Number.parseInt(argv[++i] ?? "", 10) || batch;
    else if (a === "--prefix") prefix = argv[++i];
  }
  return { baseUrl, batch, prefix };
}

function runScript(relative: string, extra: string[]): Promise<number> {
  const script = path.join(repoRoot, relative);
  return new Promise((resolve, reject) => {
    const child = spawn("npx", ["tsx", script, ...extra], {
      cwd: repoRoot,
      stdio: "inherit",
      shell: true,
      env: process.env,
    });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

async function main() {
  const { baseUrl, batch, prefix } = parseArgs(process.argv.slice(2));
  logger.info({ baseUrl, batch, prefix }, "pose index all: start");

  const prefixArgs = prefix ? ["--prefix", prefix] : [];

  let detectRounds = 0;
  for (;;) {
    detectRounds += 1;
    const code = await runScript("scripts/pose-detect.ts", [
      "--base-url",
      baseUrl,
      "--limit",
      String(batch),
      ...prefixArgs,
    ]);
    if (code !== 0) {
      logger.error({ code, detectRounds }, "pose:detect batch failed");
      process.exit(code);
    }
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient();
    const remaining = await prisma.reference.count({
      where: {
        isPublic: true,
        isApproved: true,
        posePrediction: null,
        ...(prefix
          ? {
              OR: [{ folderPath: prefix }, { folderPath: { startsWith: `${prefix}/` } }],
            }
          : {}),
      },
    });
    await prisma.$disconnect();
    logger.info({ detectRounds, remaining }, "detect batch done");
    if (remaining === 0) break;
  }

  let featurizeRounds = 0;
  for (;;) {
    featurizeRounds += 1;
    const code = await runScript("scripts/pose-featurize.ts", [
      "--limit",
      String(batch * 2),
      ...prefixArgs,
    ]);
    if (code !== 0) {
      logger.error({ code, featurizeRounds }, "pose:featurize batch failed");
      process.exit(code);
    }
    const { PrismaClient, Prisma } = await import("@prisma/client");
    const { FEATURE_VERSION } = await import("../src/features/pose/lib/pose-features");
    const prisma = new PrismaClient();
    const pending = await prisma.posePrediction.count({
      where: {
        NOT: { rawLandmarks2d: { equals: Prisma.JsonNull } },
        OR: [{ featureVersion: { not: FEATURE_VERSION } }, { featureVersion: "" }],
        ...(prefix
          ? {
              reference: {
                OR: [{ folderPath: prefix }, { folderPath: { startsWith: `${prefix}/` } }],
              },
            }
          : {}),
      },
    });
    await prisma.$disconnect();
    logger.info({ featurizeRounds, pending }, "featurize batch done");
    if (pending === 0) break;
  }

  logger.info({ detectRounds, featurizeRounds }, "pose index all: complete");
}

main().catch((err) => {
  logger.error(err, "pose index all fatal");
  process.exit(1);
});