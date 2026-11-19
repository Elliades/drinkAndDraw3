/**
 * Export pose rows keyed by storageKey (for prod import after redeploy).
 *
 * Usage:
 *   npx tsx scripts/export-pose-by-storage-key.ts --out scripts/.cache/pose-sync.jsonl
 *   npx tsx scripts/export-pose-by-storage-key.ts --prefix "Daily Sketching Female - Best of 2025"
 */

import { config as loadDotenv } from "dotenv";
loadDotenv({ path: ".env.local", override: true });

import fs from "node:fs";
import path from "node:path";
import { createGzip } from "node:zlib";
import { TagKind } from "@prisma/client";
import { prisma } from "../src/db/client";
import { logger } from "../src/lib/logger";

function parseArgs(argv: string[]) {
  let out = path.join("scripts", ".cache", "pose-sync.jsonl.gz");
  let prefix: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") out = argv[++i] ?? out;
    else if (a === "--prefix") prefix = argv[++i];
  }
  return { out: path.resolve(out), prefix };
}

async function main() {
  const { out, prefix } = parseArgs(process.argv.slice(2));
  fs.mkdirSync(path.dirname(out), { recursive: true });

  const rows = await prisma.posePrediction.findMany({
    where: {
      ...(prefix
        ? {
            reference: {
              OR: [{ folderPath: prefix }, { folderPath: { startsWith: `${prefix}/` } }],
            },
          }
        : {}),
    },
    include: {
      reference: {
        select: {
          storageKey: true,
          tags: { where: { kind: TagKind.POSE }, select: { tag: { select: { name: true } } } },
        },
      },
    },
    orderBy: { computedAt: "asc" },
  });

  const gzip = createGzip();
  const stream = fs.createWriteStream(out);
  gzip.pipe(stream);

  for (const row of rows) {
    const line = JSON.stringify({
      storageKey: row.reference.storageKey,
      prediction: {
        source: row.source,
        modelVersion: row.modelVersion,
        featureVersion: row.featureVersion,
        confidence: row.confidence,
        rawLandmarks2d: row.rawLandmarks2d,
        rawWorldLandmarks3d: row.rawWorldLandmarks3d,
        jointAngles: row.jointAngles,
        limbStates: row.limbStates,
        embedding: row.embedding,
      },
      poseTags: row.reference.tags.map((t) => t.tag.name),
    });
    gzip.write(line + "\n");
  }

  await new Promise<void>((resolve, reject) => {
    gzip.end();
    stream.on("finish", () => resolve());
    stream.on("error", reject);
  });

  logger.info({ out, rows: rows.length }, "pose export done");
  await prisma.$disconnect();
}

main().catch(async (err) => {
  logger.error(err, "export-pose fatal");
  await prisma.$disconnect();
  process.exit(1);
});