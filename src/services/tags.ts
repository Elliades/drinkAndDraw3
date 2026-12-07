import "server-only";
import { prisma } from "@/db/client";
import { normalizeTagName } from "@/domain/tags";
import { fieldTextMatch } from "@/domain/textQuery";

export interface TagWithCount {
  name: string;
  referenceCount: number;
  drawingCount: number;
}

export async function listPoseTags(opts: { limit?: number } = {}): Promise<TagWithCount[]> {
  const limit = opts.limit ?? 100;
  const rows = await prisma.tag.findMany({
    where: { name: { startsWith: "pose:" } },
    take: limit,
    orderBy: { name: "asc" },
    select: {
      name: true,
      _count: { select: { references: true, drawings: true } },
    },
  });
  return rows.map((r) => ({
    name: r.name,
    referenceCount: r._count.references,
    drawingCount: r._count.drawings,
  }));
}

export async function listTags(opts: { limit?: number; excludePose?: boolean } = {}): Promise<TagWithCount[]> {
  const limit = opts.limit ?? 200;
  const rows = await prisma.tag.findMany({
    where: opts.excludePose ? { NOT: { name: { startsWith: "pose:" } } } : undefined,
    take: limit,
    orderBy: { name: "asc" },
    select: {
      name: true,
      _count: { select: { references: true, drawings: true } },
    },
  });
  return rows.map((r) => ({
    name: r.name,
    referenceCount: r._count.references,
    drawingCount: r._count.drawings,
  }));
}

export async function searchTags(query: string, limit = 20): Promise<TagWithCount[]> {
  const norm = normalizeTagName(query);
  if (!norm) return listTags({ limit });
  const rows = await prisma.tag.findMany({
    where: fieldTextMatch("name", norm),
    take: limit,
    orderBy: { name: "asc" },
    select: {
      name: true,
      _count: { select: { references: true, drawings: true } },
    },
  });
  return rows.map((r) => ({
    name: r.name,
    referenceCount: r._count.references,
    drawingCount: r._count.drawings,
  }));
}

/** Tags that are only numbers or punctuation, e.g. "(104)" or "&", come from file names. */
const JUNK_TAG = /^[\s()\d&+\-_.#]*$/;
/** Filler words that leak in from folder names. */
const FILLER_TAGS = new Set(["and", "the", "of", "a", "part", "version", "full", "new", "best"]);

/** Most-used subject tags (pose tags and filename noise excluded), busiest first. */
export async function listPopularTags(limit: number): Promise<{ name: string; count: number }[]> {
  const rows = await prisma.tag.findMany({
    where: { NOT: { name: { startsWith: "pose:" } } },
    orderBy: { references: { _count: "desc" } },
    take: limit * 2,
    select: { name: true, _count: { select: { references: true } } },
  });
  return rows
    .filter((r) => r._count.references > 0 && !JUNK_TAG.test(r.name) && !FILLER_TAGS.has(r.name))
    .slice(0, limit)
    .map((r) => ({ name: r.name, count: r._count.references }));
}
