import { listPopularTags } from "@/services/tags";
import { SessionBuilder } from "./SessionBuilder";
import { parsePlan } from "@/domain/practice-plan";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ tags?: string; plan?: string }>;
}

export default async function LabPracticePage({ searchParams }: PageProps) {
  const params = await searchParams;
  const tags = await listPopularTags(80).catch(() => []);
  const initialTags = params.tags ? params.tags.split(",").map((t) => t.trim()).filter(Boolean) : [];
  const initialPlan = parsePlan(params.plan);

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 md:px-6 md:pt-14">
      <header className="dd-rise mb-10 max-w-2xl">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">Session builder</p>
        <h1 className="font-serif text-5xl leading-[0.95] md:text-7xl">
          Set the <span className="italic">rhythm</span>.
        </h1>
        <p className="mt-4 text-foreground/80">
          Stack rounds of poses, from quick gestures to long studies, and narrow the library to what you want to draw.
        </p>
      </header>
      <SessionBuilder
        tags={tags}
        initialTags={initialTags}
        initialPlan={initialPlan}
      />
    </div>
  );
}
