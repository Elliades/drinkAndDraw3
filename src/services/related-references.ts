import "server-only";
import { createHash } from "node:crypto";
import { TagKind } from "@prisma/client";
import { prisma } from "@/db/client";
import { FEATURE_VECTOR_DIM, maskedCosineSimilarity } from "@/features/pose/lib/pose-features";
import { getReferencesByIdsInOrder, type ReferenceListItem } from "@/services/references";

/**
 * "More like this" feed, Pinterest style: the references most similar to a target come first,
 * then the ranking naturally drifts towards less and less related images.
 *
 * Similarity blends three signals:
 *  - descriptive tags (USER/ADMIN), IDF-weighted cosine so rare tags count more than ubiquitous ones
 *  - pose: embedding cosine (when both sides have one) plus POSE tag overlap
 *  - folder proximity: share of leading folder segments in common
 * A small deterministic jitter (seeded by the target id) breaks ties and shuffles the long tail,
 * so the far end of the feed is a varied mix instead of a fixed order.
 */

const WEIGHT_TAGS = 0.5;
const WEIGHT_POSE = 0.3;
const WEIGHT_FOLDER = 0.2;
const JITTER = 0.04;
/** Sin/cos-encoded pose vectors are positively correlated; rescale cosine from [floor, 1] to [0, 1]. */
const POSE_COSINE_FLOOR = 0.6;
/** Same-folder items past roughly this many start yielding to close neighbours from other sets. */
const FOLDER_SATURATION = 15;

const INDEX_TTL_MS = 10 * 60 * 1000;
const MAX_CACHED_RANKINGS = 64;

interface IndexEntry {
  id: string;
  folderSegments: string[];
  /** Descriptive tag ids (USER + ADMIN). */
  tags: number[];
  poseTags: number[];
  embedding: Float32Array | null;
}

interface RelatedIndex {
  entries: IndexEntry[];
  byId: Map<string, IndexEntry>;
  /** IDF weight per descriptive tag id. */
  idf: Float64Array;
  loadedAt: number;
}

let cachedIndex: RelatedIndex | null = null;
let indexPromise: Promise<RelatedIndex> | null = null;
const rankingCache = new Map<string, string[]>();

export function invalidateRelatedReferencesCache(): void {
  cachedIndex = null;
  indexPromise = null;
  rankingCache.clear();
}

/**
 * Pose embeddings are optional: environments where the pose pipeline (or its migration) has not
 * run still get tag + folder similarity.
 */
async function loadPoseEmbeddings(): Promise<Map<string, Float32Array>> {
  try {
    const rows = await prisma.posePrediction.findMany({
      where: { embedding: { isEmpty: false } },
      select: { referenceId: true, embedding: true },
    });
    return new Map(
      rows
        .filter((r) => r.embedding.length === FEATURE_VECTOR_DIM)
        .map((r) => [r.referenceId, new Float32Array(r.embedding)]),
    );
  } catch {
    return new Map();
  }
}

async function buildIndex(): Promise<RelatedIndex> {
  const [rows, embeddings] = await Promise.all([
    prisma.reference.findMany({
      where: { isPublic: true, isApproved: true },
      select: {
        id: true,
        folderPath: true,
        tags: { select: { tagId: true, kind: true } },
      },
    }),
    loadPoseEmbeddings(),
  ]);

  // Intern tag cuid strings into small integers for fast set operations.
  const tagIndex = new Map<string, number>();
  const intern = (tagId: string) => {
    let n = tagIndex.get(tagId);
    if (n === undefined) {
      n = tagIndex.size;
      tagIndex.set(tagId, n);
    }
    return n;
  };

  const entries: IndexEntry[] = rows.map((r) => {
    const tags = new Set<number>();
    const poseTags = new Set<number>();
    for (const t of r.tags) {
      if (t.kind === TagKind.POSE) poseTags.add(intern(t.tagId));
      else tags.add(intern(t.tagId));
    }
    return {
      id: r.id,
      folderSegments: r.folderPath ? r.folderPath.split("/") : [],
      tags: [...tags],
      poseTags: [...poseTags],
      embedding: embeddings.get(r.id) ?? null,
    };
  });

  const df = new Uint32Array(tagIndex.size);
  for (const e of entries) for (const t of e.tags) df[t]! += 1;
  const n = Math.max(1, entries.length);
  const idf = new Float64Array(tagIndex.size);
  for (let i = 0; i < df.length; i++) idf[i] = Math.log(1 + n / Math.max(1, df[i]!));

  return {
    entries,
    byId: new Map(entries.map((e) => [e.id, e])),
    idf,
    loadedAt: Date.now(),
  };
}

async function getIndex(): Promise<RelatedIndex> {
  if (cachedIndex && Date.now() - cachedIndex.loadedAt < INDEX_TTL_MS) return cachedIndex;
  if (!indexPromise) {
    indexPromise = buildIndex()
      .then((idx) => {
        cachedIndex = idx;
        rankingCache.clear();
        return idx;
      })
      .finally(() => {
        indexPromise = null;
      });
  }
  // Serve the stale index while a refresh is in flight.
  return cachedIndex ?? indexPromise;
}

function weightedTagCosine(
  targetTags: Set<number>,
  targetNorm: number,
  other: number[],
  idf: Float64Array,
): number {
  if (targetNorm === 0 || other.length === 0) return 0;
  let dot = 0;
  let normB = 0;
  for (const t of other) {
    const w2 = idf[t]! * idf[t]!;
    normB += w2;
    if (targetTags.has(t)) dot += w2;
  }
  if (normB === 0) return 0;
  return dot / (targetNorm * Math.sqrt(normB));
}

function jaccard(aSet: Set<number>, b: number[]): number {
  if (aSet.size === 0 || b.length === 0) return 0;
  let inter = 0;
  for (const t of b) if (aSet.has(t)) inter++;
  return inter / (aSet.size + b.length - inter);
}

function folderSimilarity(a: string[], b: string[]): number {
  const depth = Math.max(a.length, b.length);
  if (depth === 0) return 0;
  let shared = 0;
  while (shared < a.length && shared < b.length && a[shared] === b[shared]) shared++;
  return shared / depth;
}

function jitter(id: string, seed: string): number {
  const h = createHash("md5")
    .update(seed + id)
    .digest();
  return (h.readUInt32BE(0) / 0xffffffff) * JITTER;
}

function rankAgainst(target: IndexEntry, index: RelatedIndex): string[] {
  const { idf } = index;
  const targetTags = new Set(target.tags);
  const targetPoseTags = new Set(target.poseTags);
  let normA = 0;
  for (const t of target.tags) normA += idf[t]! * idf[t]!;
  normA = Math.sqrt(normA);

  const scored: Array<{ id: string; score: number }> = [];
  for (const e of index.entries) {
    if (e.id === target.id) continue;

    const tagSim = weightedTagCosine(targetTags, normA, e.tags, idf);

    const poseTagSim = jaccard(targetPoseTags, e.poseTags);
    let poseSim = poseTagSim;
    if (target.embedding && e.embedding) {
      const cos = maskedCosineSimilarity(target.embedding, e.embedding);
      const embSim = Math.max(0, (cos - POSE_COSINE_FLOOR) / (1 - POSE_COSINE_FLOOR));
      poseSim = 0.6 * embSim + 0.4 * poseTagSim;
    }

    const folderSim = folderSimilarity(target.folderSegments, e.folderSegments);

    const score =
      WEIGHT_TAGS * tagSim +
      WEIGHT_POSE * poseSim +
      WEIGHT_FOLDER * folderSim +
      jitter(e.id, target.id);
    scored.push({ id: e.id, score });
  }

  scored.sort((a, b) => b.score - a.score);

  // Folder saturation: a series shares identical tags, so without this one big folder would fill
  // hundreds of slots in a row. The k-th item of any folder (in score order) gets its score scaled
  // by 1 / (1 + k / FOLDER_SATURATION), so neighbouring sets interleave as the feed drifts.
  const seenPerFolder = new Map<string, number>();
  for (const s of scored) {
    const folder = index.byId.get(s.id)!.folderSegments.join("/");
    const k = seenPerFolder.get(folder) ?? 0;
    seenPerFolder.set(folder, k + 1);
    s.score /= 1 + k / FOLDER_SATURATION;
  }
  scored.sort((a, b) => b.score - a.score);

  return scored.map((s) => s.id);
}

async function getRanking(referenceId: string): Promise<string[] | null> {
  const cached = rankingCache.get(referenceId);
  if (cached) {
    // Refresh LRU position.
    rankingCache.delete(referenceId);
    rankingCache.set(referenceId, cached);
    return cached;
  }

  const index = await getIndex();
  const target = index.byId.get(referenceId);
  if (!target) return null;

  const ranking = rankAgainst(target, index);
  rankingCache.set(referenceId, ranking);
  if (rankingCache.size > MAX_CACHED_RANKINGS) {
    const oldest = rankingCache.keys().next().value;
    if (oldest !== undefined) rankingCache.delete(oldest);
  }
  return ranking;
}

export interface RelatedReferencesResult {
  items: ReferenceListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function listRelatedReferences(
  referenceId: string,
  opts: { page?: number; pageSize?: number } = {},
): Promise<RelatedReferencesResult> {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, opts.pageSize ?? 30));
  const ranking = (await getRanking(referenceId)) ?? [];
  const total = ranking.length;
  const slice = ranking.slice((page - 1) * pageSize, page * pageSize);
  const items = await getReferencesByIdsInOrder(slice);
  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
