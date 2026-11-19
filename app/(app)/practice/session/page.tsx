import { getReferenceById } from "@/services/references";
import { PROGRAMS, parsePlan } from "@/domain/practice-plan";
import { SessionPlayer } from "./SessionPlayer";

export const dynamic = "force-dynamic";
export const metadata = { title: "Drawing session" };

interface PageProps {
  searchParams: Promise<{
    plan?: string;
    tags?: string;
    /** Draw this reference first. */
    ref?: string;
    /** Legacy single-round URLs: ?duration=60&count=10 */
    duration?: string;
    count?: string;
  }>;
}

export default async function SessionPage({ searchParams }: PageProps) {
  const params = await searchParams;
  let plan = parsePlan(params.plan);
  if (!plan.length && (params.duration || params.count)) {
    plan = parsePlan(`${params.duration ?? "60"}x${params.count ?? "10"}`);
  }
  if (!plan.length) plan = PROGRAMS[0]!.plan;

  const tags = params.tags ? params.tags.split(",").map((t) => t.trim()).filter(Boolean) : [];
  const first = params.ref ? await getReferenceById(params.ref).catch(() => null) : null;

  return <SessionPlayer plan={plan} tags={tags} firstRef={first} />;
}
