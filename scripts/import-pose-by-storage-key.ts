/**
 * Import pose rows exported by export-pose-by-storage-key.ts (matches prod refs by storageKey).
 *
 * Usage:
 *   npx tsx scripts/import-pose-by-storage-key.ts --in scripts/.cache/pose-sync.jsonl.gz
 */

import { config as loadDotenv } from "dotenv";
loadDotenv({ path: ".env.local", override: true });

import fs from "node:fs";
import path from "node:path";
import { createGunzip } from "node:zlib";
import readline from "node:readline";
import { PoseSource, Prisma, TagKind } from "@prisma/client";
import { prisma } from "../src/db/client";
import { logger } from "../src/lib/logger";

function parseArgs(argv: string[]) {
  let input = path.join("scripts", ".cache", "pose-sync.jsonl.gz");
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--in") input = argv[++i] ?? input;
    else if (a === "--dry-run") dryRun = true;
  }
  return { input: path.resolve(input), dryRun };
}

async function ensurePoseTag(name: string): Promise<string> {
  const tag = await prisma.tag.upsert({
    where: { name },
    create: { name },
    update: {},
    select: { id: true },
  });
  return tag.id;
}

async function syncPoseTags(referenceId: string, tagNames: string[]) {
  await prisma.referenceTag.deleteMany({ where: { referenceId, kind: TagKind.POSE } });
  for (const name of tagNames) {
    const tagId = await ensurePoseTag(name);
    await prisma.referenceTag.create({
      data: { referenceId, tagId, kind: TagKind.POSE },
    });
  }
}

type Line = {
  storageKey: string;
  prediction: {
    source: PoseSource;
    modelVersion: string;
    featureVersion: string;
    confidence: number | null;
    rawLandmarks2d: unknown;
    rawWorldLandmarks3d: unknown;
    jointAngles: unknown;
    limbStates: unknown;
    embedding: number[];
  };
  poseTags: string[];
};

async function main() {
  const { input, dryRun } = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(input)) throw new Error(`missing file: ${input}`);

  const raw = fs.createReadStream(input);
  const gunzip = input.endsWith(".gz") ? raw.pipe(createGunzip()) : raw;
  const rl = readline.createInterface({ input: gunzip, crlfDelay: Infinity });

  let imported = 0;
  let skipped = 0;

  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const rec = JSON.parse(trimmed) as Line;
    const ref = await prisma.reference.findUnique({
      where: { storageKey: rec.storageKey },
      select: { id: true },
    });
    if (!ref) {
      skipped += 1;
      continue;
    }
    if (dryRun) {
      imported += 1;
      continue;
    }
    const p = rec.prediction;
    await prisma.posePrediction.upsert({
      where: { referenceId: ref.id },
      create: {
        referenceId: ref.id,
        source: p.source,
        modelVersion: p.modelVersion,
        featureVersion: p.featureVersion,
        confidence: p.confidence,
        rawLandmarks2d: p.rawLandmarks2d as Prisma.InputJsonValue,
        rawWorldLandmarks3d: p.rawWorldLandmarks3d as Prisma.InputJsonValue,
        jointAngles: p.jointAngles as Prisma.InputJsonValue,
        limbStates: p.limbStates as Prisma.InputJsonValue,
        embedding: p.embedding,
      },
      update: {
        source: p.source,
        modelVersion: p.modelVersion,
        featureVersion: p.featureVersion,
        confidence: p.confidence,
        rawLandmarks2d: p.rawLandmarks2d as Prisma.InputJsonValue,
        rawWorldLandmarks3d: p.rawWorldLandmarks3d as Prisma.InputJsonValue,
        jointAngles: p.jointAngles as Prisma.InputJsonValue,
        limbStates: p.limbStates as Prisma.InputJsonValue,
        embedding: p.embedding,
      },
    });
    await syncPoseTags(ref.id, rec.poseTags);
    imported += 1;
    if (imported % 500 === 0) logger.info({ imported, skipped }, "import progress");
  }

  logger.info({ imported, skipped, dryRun }, "pose import done");
  await prisma.$disconnect();
}

main().catch(async (err) => {
  logger.error(err, "import-pose fatal");
  await prisma.$disconnect();
  process.exit(1);
});