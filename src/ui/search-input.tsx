"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export function SearchInput({ defaultValue = "", size = "default" }: { defaultValue?: string; size?: "default" | "lg" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(defaultValue || searchParams.get("q") || "");
  const lg = size === "lg";

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = value.trim();
        router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
      }}
      className={cn("group relative w-full", lg ? "max-w-2xl" : "max-w-md")}
    >
      <Search
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary",
          lg ? "left-6 h-5 w-5" : "left-4 h-4 w-4",
        )}
      />
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search references, drawings, people…"
        type="search"
        aria-label="Search"
        autoFocus={lg}
        className={cn(
          "w-full rounded-full border border-input bg-card shadow-soft transition-shadow placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-4 focus:ring-accent [&::-webkit-search-cancel-button]:hidden",
          lg ? "h-16 pl-14 pr-16 text-lg" : "h-11 pl-11 pr-12 text-sm",
        )}
      />
      <button
        type="submit"
        aria-label="Search"
        className={cn(
          "absolute right-2 top-1/2 grid -translate-y-1/2 place-items-center rounded-full bg-foreground text-background transition-transform hover:scale-105",
          lg ? "h-12 w-12" : "h-8 w-8",
        )}
      >
        <ArrowRight className={lg ? "h-5 w-5" : "h-4 w-4"} />
      </button>
    </form>
  );
}
