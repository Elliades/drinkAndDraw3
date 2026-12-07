import { textMatchesQuery } from "@/domain/textQuery";

export interface FolderRow {
  path: string;
  count: number;
}

export interface FolderTreeNode {
  name: string;
  path: string;
  /** Images in this folder and all its descendants. */
  count: number;
  children: FolderTreeNode[];
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Builds a nested tree (with aggregated counts) from flat `folderPath` rows. */
export function buildFolderTree(rows: readonly FolderRow[]): FolderTreeNode[] {
  const root: FolderTreeNode = { name: "", path: "", count: 0, children: [] };
  const byPath = new Map<string, FolderTreeNode>([["", root]]);

  for (const row of rows) {
    if (!row.path) continue;
    const parts = row.path.split("/").filter(Boolean);
    let parent = root;
    let acc = "";
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      let node = byPath.get(acc);
      if (!node) {
        node = { name: part, path: acc, count: 0, children: [] };
        byPath.set(acc, node);
        parent.children.push(node);
      }
      node.count += row.count;
      parent = node;
    }
  }

  const sort = (nodes: FolderTreeNode[]) => {
    nodes.sort((a, b) => collator.compare(a.name, b.name));
    for (const n of nodes) sort(n.children);
  };
  sort(root.children);
  return root.children;
}

export function findFolderNode(
  nodes: readonly FolderTreeNode[],
  path: string,
): FolderTreeNode | undefined {
  for (const n of nodes) {
    if (n.path === path) return n;
    if (path.startsWith(`${n.path}/`)) return findFolderNode(n.children, path);
  }
  return undefined;
}

/** Returns the subset of the tree whose names match `query` (ancestors of matches are kept).
 *  A name matches when it, or one of its words, starts with the query: "weap" finds Weapon, "men" does not find Women. */
export function filterFolderTree(nodes: readonly FolderTreeNode[], query: string): FolderTreeNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...nodes];
  const out: FolderTreeNode[] = [];
  for (const n of nodes) {
    if (textMatchesQuery(n.name, q)) {
      out.push(n);
      continue;
    }
    const children = filterFolderTree(n.children, q);
    if (children.length > 0) out.push({ ...n, children });
  }
  return out;
}
