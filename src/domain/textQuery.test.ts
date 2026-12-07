import { describe, expect, it } from "vitest";
import { fieldTextMatch, textMatchesQuery, textQueryNeedles } from "./textQuery";

describe("textMatchesQuery", () => {
  it("matches the whole name and the start of a later word", () => {
    expect(textMatchesQuery("men", "men")).toBe(true);
    expect(textMatchesQuery("Men", "men")).toBe(true);
    expect(textMatchesQuery("old men", "men")).toBe(true);
    expect(textMatchesQuery("male-men", "men")).toBe(true);
    expect(textMatchesQuery("Weapon", "weap")).toBe(true);
    expect(textMatchesQuery("female hands", "hand")).toBe(true);
  });

  it("does not match a query buried inside another word", () => {
    expect(textMatchesQuery("women", "men")).toBe(false);
    expect(textMatchesQuery("Women", "men")).toBe(false);
    expect(textMatchesQuery("woman", "man")).toBe(false);
    expect(textMatchesQuery("element", "men")).toBe(false);
    expect(textMatchesQuery("sketch", "etch")).toBe(false);
    expect(textMatchesQuery("women-standing.jpg", "men")).toBe(false);
  });

  it("matches everything when the query is blank", () => {
    expect(textMatchesQuery("women", "  ")).toBe(true);
  });
});

describe("fieldTextMatch", () => {
  it("builds prefix and word-start filters, never a bare contains of the query", () => {
    const where = fieldTextMatch("name", "men");
    const filters = where.OR.map((clause) => clause.name);
    expect(filters).toContainEqual({ startsWith: "men", mode: "insensitive" });
    expect(filters).toContainEqual({ contains: " men", mode: "insensitive" });
    expect(filters).toContainEqual({ contains: "-men", mode: "insensitive" });
    expect(filters.some((f) => f && typeof f === "object" && "contains" in f && f.contains === "men")).toBe(false);
    expect(textQueryNeedles("men")?.prefix).toBe("men");
  });
});
