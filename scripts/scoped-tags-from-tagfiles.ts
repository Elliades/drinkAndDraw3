import { config as loadDotenv } from "dotenv";
loadDotenv({ path: ".env.local", override: true });

/**
 * Apply tag.txt USER tags only for references under given top-level folder prefixes.
 * Does not wipe USER tags on the rest of the library.
 *
 * Usage:
 *   npx tsx scripts/scoped-tags-from-tagfiles.ts --root /data/images --prefixes "Album A,Album B"
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { TagKind } from "@prisma/client";
import { prisma } from "../src/db/client";
import { normalizeFolderPath } from "../src/domain/folders";
import { normalizeTagSetForReference } from "../src/domain/tagReferenceNormalization";
import { logger } from "../src/lib/logger";
import {
  deepestTagsForReferenceFolder,
  readTagFileMapRecursive,
} from "./sync-reference-tags-from-tagfiles";

async function ensureTagIdsByNames(names: ReadonlySet<string>): Promise<Map<string, string>> {
  const byName = new Map<string, string>();
  const list = [...names];
  for (const name of list) {
    await prisma.tag.upsert({ where: { name }, update: {}, create: { name } });
  }
  const rows = await prisma.tag.findMany({ where: { name: { in: list } } });
  for (const t of rows) byName.set(t.name, t.id);
  return byName;
}

function parseArgs(argv: string[]): { root: string; prefixes: string[] } {
  let root = process.env.MODEL_VIVANT_DIR?.trim() || "/data/images";
  let prefixes: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--root") root = argv[++i] ?? root;
    else if (a === "--prefixes") {
      const raw = argv[++i] ?? "";
      prefixes = raw
        .split(",")
        .map((p) => normalizeFolderPath(p.trim()))
        .filter(Boolean);
    }
  }
  if (prefixes.length === 0) throw new Error("--prefixes required");
  return { root, prefixes };
}

export async function runScopedTagsFromTagfiles(opts: {
  root: string;
  prefixes: string[];
}): Promise<{ references: number; userTagRowsCreated: number }> {
  const { root, prefixes } = opts;
  const tagByFolder = await readTagFileMapRecursive(root);
  const refs = await prisma.reference.findMany({
    where: {
      OR: prefixes.flatMap((p) => [
        { folderPath: p },
        { folderPath: { startsWith: `${p}/` } },
      ]),
    },
    select: { id: true, folderPath: true },
  });

  logger.info({ root, prefixes, refs: refs.length, tagTxtFolders: tagByFolder.size }, "scoped-tags start");

  const allNames = new Set<string>();
  for (const r of refs) {
    const rawTags = deepestTagsForReferenceFolder(r.folderPath ?? "", tagByFolder);
    const { tags } = normalizeTagSetForReference(rawTags);
    for (const t of tags) allNames.add(t);
  }
  const tagNameToId = await ensureTagIdsByNames(allNames);

  let userTagRowsCreated = 0;
  for (const r of refs) {
    await prisma.referenceTag.deleteMany({ where: { referenceId: r.id, kind: TagKind.USER } });
    const rawTags = deepestTagsForReferenceFolder(r.folderPath ?? "", tagByFolder);
    const { tags } = normalizeTagSetForReference(rawTags);
    if (tags.length === 0) continue;
    const data = tags
      .map((tagName) => {
        const tagId = tagNameToId.get(tagName);
        if (!tagId) return null;
        return {
          referenceId: r.id,
          tagId,
          kind: TagKind.USER,
          addedById: null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    const created = await prisma.referenceTag.createMany({ data, skipDuplicates: true });
    userTagRowsCreated += created.count;
  }

  logger.info({ references: refs.length, userTagRowsCreated }, "scoped-tags done");
  return { references: refs.length, userTagRowsCreated };
}

async function main() {
  const { root, prefixes } = parseArgs(process.argv.slice(2));
  await runScopedTagsFromTagfiles({ root, prefixes });
  await prisma.$disconnect();
}

const isRunDirectly =
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1] ?? "");

if (isRunDirectly) {
  main().catch(async (err) => {
  logger.error(err, "scoped-tags fatal");
  await prisma.$disconnect();
    process.exit(1);
  });
}
