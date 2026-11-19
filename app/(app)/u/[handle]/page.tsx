import Link from "next/link";
import { notFound } from "next/navigation";
import type { Route } from "next";
import { LogOut, Upload } from "lucide-react";
import { prisma } from "@/db/client";
import { getOptionalUser } from "@/auth/guards";
import { listDrawings } from "@/services/drawings";
import { buttonClasses } from "@/ui/button";
import { signOutAction } from "../../profile/actions";

interface PageProps {
  params: Promise<{ handle: string }>;
}

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps) {
  const { handle } = await params;
  return { title: `@${handle}` };
}

const since = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" });

export default async function ProfilePage({ params }: PageProps) {
  const { handle } = await params;

  const user = await prisma.user.findUnique({
    where: { handle },
    select: {
      id: true,
      name: true,
      handle: true,
      image: true,
      createdAt: true,
      _count: { select: { uploadedDrawings: true, favorites: true, comments: true } },
    },
  });
  if (!user) notFound();

  const [viewer, drawings] = await Promise.all([
    getOptionalUser(),
    listDrawings({ ownerId: user.id, publicOnly: true, pageSize: 24 }),
  ]);
  const isMe = viewer?.id === user.id;
  const display = user.name ?? user.handle ?? "Artist";

  const stats = [
    { value: user._count.uploadedDrawings, label: "drawings" },
    { value: user._count.favorites, label: "favorites" },
    { value: user._count.comments, label: "comments" },
  ];

  return (
    <div className="page space-y-14 pt-8 md:pt-14">
      <header className="dd-rise flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <div className="flex items-center gap-5">
          {user.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.image} alt="" className="h-24 w-24 rounded-full object-cover ring-4 ring-card md:h-32 md:w-32" />
          ) : (
            <span className="grid h-24 w-24 place-items-center rounded-full bg-primary font-serif text-5xl text-primary-foreground ring-4 ring-card md:h-32 md:w-32 md:text-6xl">
              {display.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div>
            <h1 className="font-serif text-5xl leading-none md:text-7xl">{display}</h1>
            <p className="mt-2 text-muted-foreground">
              @{user.handle} · drawing since {since.format(user.createdAt)}
            </p>
          </div>
        </div>
        {isMe ? (
          <div className="flex flex-wrap gap-2">
            <Link href="/drawings/new" className={buttonClasses("default", "default")}>
              <Upload className="h-4 w-4" /> Upload
            </Link>
            <form action={signOutAction}>
              <button type="submit" className={buttonClasses("outline", "default")}>
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </form>
          </div>
        ) : null}
      </header>

      <div className="dd-rise grid grid-cols-3 gap-3 md:max-w-xl" style={{ ["--d" as string]: 1 }}>
        {stats.map((s) => (
          <div key={s.label} className="rounded-3xl border border-border bg-card p-5 shadow-soft">
            <p className="font-serif text-5xl leading-none tabular-nums">{s.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      <section className="space-y-6">
        <h2 className="border-b border-border pb-3 font-serif text-4xl">Sketchbook</h2>
        {drawings.items.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-border px-6 py-16 text-center text-muted-foreground">
            {isMe ? "Your public drawings will show up here." : "No public drawings yet."}
          </p>
        ) : (
          <div className="columns-2 gap-4 md:columns-3 lg:columns-4 [&>*]:mb-4">
            {drawings.items.map((d) => (
              <Link
                key={d.id}
                href={`/drawings/${d.id}` as Route}
                className="dd-reveal group block break-inside-avoid overflow-hidden rounded-2xl bg-card shadow-soft transition-all hover:-translate-y-1 hover:shadow-lifted"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={d.url}
                  alt={d.title ?? "Drawing"}
                  loading="lazy"
                  className="w-full object-cover"
                  style={{ aspectRatio: d.width && d.height ? `${d.width} / ${d.height}` : undefined }}
                />
                {d.title ? <p className="truncate px-3 py-2.5 font-serif text-lg">{d.title}</p> : null}
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
