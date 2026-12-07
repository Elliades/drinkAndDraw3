/**
 * Match a search query against a name (a tag, a title, a folder) at the start of a word.
 * "men" matches "men" and "old men", and does not match "women".
 */

const SEPARATORS = [" ", "-", "_", "/", ".", "(", ")", "[", "]"] as const;

export function textQueryNeedles(query: string): { prefix: string; infixes: string[] } | null {
  const prefix = query.trim().toLowerCase();
  if (!prefix) return null;
  return { prefix, infixes: SEPARATORS.map((sep) => sep + prefix) };
}

export function textMatchesQuery(text: string, query: string): boolean {
  const needles = textQueryNeedles(query);
  if (!needles) return true;
  const hay = text.toLowerCase();
  if (hay.startsWith(needles.prefix)) return true;
  return needles.infixes.some((infix) => hay.includes(infix));
}

type StringMatch =
  | { startsWith: string; mode: "insensitive" }
  | { contains: string; mode: "insensitive" };

/** Prisma string filters: the column starts with the query, or a word inside it does. */
export function textMatchFilters(query: string): StringMatch[] {
  const needles = textQueryNeedles(query);
  if (!needles) return [];
  return [
    { startsWith: needles.prefix, mode: "insensitive" },
    ...needles.infixes.map((contains) => ({ contains, mode: "insensitive" as const })),
  ];
}

/** `{ OR: [...] }` fragment for one Prisma string column. Empty query matches nothing. */
export function fieldTextMatch<F extends string>(
  field: F,
  query: string,
): { OR: Array<{ [K in F]: StringMatch }> } {
  return { OR: textMatchFilters(query).map((filter) => ({ [field]: filter }) as { [K in F]: StringMatch }) };
}
