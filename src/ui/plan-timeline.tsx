import { cn } from "@/lib/utils";
import { formatDuration, planTotals, segmentColor, type Segment } from "@/domain/practice-plan";

/** Proportional bar: each segment's width = its share of total session time. */
export function PlanTimeline({
  plan,
  className,
  showLegend = false,
}: {
  plan: Segment[];
  className?: string;
  showLegend?: boolean;
}) {
  const { seconds: total } = planTotals(plan);
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex h-2 w-full gap-[3px] overflow-hidden rounded-full">
        {plan.map((s, i) => (
          <div
            key={i}
            className="h-full rounded-full transition-[flex-grow] duration-500"
            style={{ flexGrow: (s.seconds * s.count) / Math.max(1, total), background: segmentColor(s.seconds) }}
            title={`${s.count} × ${formatDuration(s.seconds)}`}
          />
        ))}
      </div>
      {showLegend ? (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {plan.map((s, i) => (
            <span key={i} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: segmentColor(s.seconds) }} />
              {s.count} × {formatDuration(s.seconds)}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
