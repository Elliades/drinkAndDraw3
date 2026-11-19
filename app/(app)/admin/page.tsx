import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { requireAdmin } from "@/auth/guards";
import { prisma } from "@/db/client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin" };

export default async function AdminHomePage() {
  await requireAdmin();

  const [refCount, drawingCount, tagCount, userCount] = await Promise.all([
    prisma.reference.count(),
    prisma.drawing.count(),
    prisma.tag.count(),
    prisma.user.count(),
  ]);

  const stats = [
    { label: "References", value: refCount, href: "/admin/references" as const, hint: "Review, retitle and tag" },
    { label: "Tags", value: tagCount, href: "/admin/tags/review" as const, hint: "Clean up numeric tags" },
    { label: "Drawings", value: drawingCount },
    { label: "Users", value: userCount },
  ];

  return (
    <div className="page space-y-10 pt-8 md:pt-14">
      <header className="dd-rise">
        <p className="kicker mb-3">Back office</p>
        <h1 className="font-serif text-5xl leading-[0.95] md:text-7xl">Admin</h1>
      </header>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s, i) => {
          const inner = (
            <>
              <div className="flex items-start justify-between">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{s.label}</p>
                {s.href ? (
                  <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-all group-hover:rotate-45 group-hover:text-primary" />
                ) : null}
              </div>
              <p className="mt-6 font-serif text-6xl leading-none tabular-nums">{s.value.toLocaleString("en")}</p>
              {s.hint ? <p className="mt-2 text-xs text-muted-foreground">{s.hint}</p> : null}
            </>
          );
          const cls = "dd-rise group block rounded-3xl border border-border bg-card p-5 shadow-soft";
          return s.href ? (
            <Link key={s.label} href={s.href} className={`${cls} transition-all hover:-translate-y-1 hover:shadow-lifted`} style={{ ["--d" as string]: i }}>
              {inner}
            </Link>
          ) : (
            <div key={s.label} className={cls} style={{ ["--d" as string]: i }}>
              {inner}
            </div>
          );
        })}
      </div>
    </div>
  );
}
