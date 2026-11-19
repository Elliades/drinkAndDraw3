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

  const where = {
    ...(prefix
      ? {
          reference: {
            OR: [{ folderPath: prefix }, { folderPath: { startsWith: `${prefix}/` } }],
          },
        }
      : {}),
  };

  const gzip = createGzip();
  const stream = fs.createWriteStream(out);
  gzip.pipe(stream);

  const pageSize = 200;
  let cursor: string | undefined;
  let total = 0;

  for (;;) {
    const rows = await prisma.posePrediction.findMany({
      where,
      take: pageSize,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: "asc" },
      include: {
        reference: {
          select: {
            id: true,
            storageKey: true,
          },
        },
      },
    });
    if (rows.length === 0) break;

    const refIds = rows.map((r) => r.reference.id);
    const tagRows = await prisma.referenceTag.findMany({
      where: { referenceId: { in: refIds }, kind: TagKind.POSE },
      select: { referenceId: true, tag: { select: { name: true } } },
    });
    const tagsByRef = new Map<string, string[]>();
    for (const t of tagRows) {
      const list = tagsByRef.get(t.referenceId) ?? [];
      list.push(t.tag.name);
      tagsByRef.set(t.referenceId, list);
    }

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
        poseTags: tagsByRef.get(row.reference.id) ?? [],
      });
      gzip.write(line + "\n");
      total += 1;
    }

    cursor = rows[rows.length - 1]?.id;
    if (rows.length < pageSize) break;
    if (total % 2000 === 0) logger.info({ total }, "pose export progress");
  }

  await new Promise<void>((resolve, reject) => {
    gzip.end();
    stream.on("finish", () => resolve());
    stream.on("error", reject);
  });

  logger.info({ out, rows: total }, "pose export done");
  await prisma.$disconnect();
}

main().catch(async (err) => {
  logger.error(err, "export-pose fatal");
  await prisma.$disconnect();
  process.exit(1);
});