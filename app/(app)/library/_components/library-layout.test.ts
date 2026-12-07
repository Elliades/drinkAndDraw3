import { describe, expect, it } from "vitest";
import { layoutMosaic, tileRatio, type Placement } from "./MasonryGrid";
import { buildFolderTree, filterFolderTree, findFolderNode } from "./folder-tree";

function item(i: number) {
  // Mostly portraits, some landscapes, like the real library.
  const landscape = i % 7 === 3;
  return {
    id: `ref-${i}-${(i * 2654435761) % 9973}`,
    width: landscape ? 1600 + ((i * 37) % 600) : 1000 + ((i * 37) % 300),
    height: landscape ? 1000 : 1400 + ((i * 53) % 400),
  };
}

const items = Array.from({ length: 300 }, (_, i) => item(i));

function overlaps(a: Placement, b: Placement) {
  return a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
}

describe("layoutMosaic", () => {
  const configs = [
    { width: 1200, columns: 6, gap: 10 },
    { width: 900, columns: 4, gap: 10 },
    { width: 360, columns: 2, gap: 6 },
  ];

  it("mixes normal and double-width tiles", () => {
    const { placements } = layoutMosaic(items, { ...configs[0]!, complete: true });
    const featured = placements.filter((p) => p.featured).length;
    expect(placements).toHaveLength(items.length);
    expect(featured).toBeGreaterThan(20);
    expect(featured).toBeLessThan(items.length / 2);
  });

  it("never overlaps tiles", () => {
    for (const cfg of configs) {
      const { placements } = layoutMosaic(items, { ...cfg, complete: true });
      for (let i = 0; i < placements.length; i++)
        for (let j = i + 1; j < placements.length; j++)
          expect(overlaps(placements[i]!, placements[j]!)).toBe(false);
    }
  });

  it("does not move tiles already laid out when a page is appended", () => {
    for (const cfg of configs) {
      const first = layoutMosaic(items.slice(0, 48), { ...cfg, complete: false });
      const all = new Map(layoutMosaic(items, { ...cfg, complete: true }).placements.map((p) => [p.id, p]));
      for (const p of first.placements) {
        const q = all.get(p.id)!;
        expect([q.x, q.y, q.w]).toEqual([p.x, p.y, p.w]);
        // Only a small stretch of a column's last tile is allowed.
        expect(q.h - p.h).toBeGreaterThanOrEqual(0);
        expect(q.h - p.h).toBeLessThanOrEqual(p.w * 0.31);
      }
    }
  });

  it("clamps extreme ratios and tolerates missing dimensions", () => {
    expect(tileRatio({ width: 5000, height: 100 })).toBe(2);
    expect(tileRatio({ width: 100, height: 5000 })).toBe(0.5);
    expect(tileRatio({ width: null, height: null })).toBe(0.75);
  });
});

describe("folder tree", () => {
  const tree = buildFolderTree([
    { path: "", count: 3 },
    { path: "Pack B/Sitting", count: 4 },
    { path: "Pack A", count: 2 },
    { path: "Pack B/Standing/Weapon", count: 5 },
    { path: "Pack 10", count: 1 },
  ]);

  it("aggregates counts and creates intermediate folders", () => {
    expect(tree.map((n) => n.name)).toEqual(["Pack 10", "Pack A", "Pack B"]);
    expect(findFolderNode(tree, "Pack B")!.count).toBe(9);
    expect(findFolderNode(tree, "Pack B/Standing")!.count).toBe(5);
  });

  it("filters while keeping ancestors of matches", () => {
    const res = filterFolderTree(tree, "weap");
    expect(res.map((n) => n.path)).toEqual(["Pack B"]);
    expect(res[0]!.children[0]!.children[0]!.path).toBe("Pack B/Standing/Weapon");
  });

  it("does not match a query buried in a longer folder name", () => {
    const withWomen = buildFolderTree([
      { path: "Women", count: 2 },
      { path: "Men", count: 1 },
    ]);
    expect(filterFolderTree(withWomen, "men").map((n) => n.path)).toEqual(["Men"]);
  });
});
