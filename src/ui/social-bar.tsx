import { Heart, ThumbsDown, ThumbsUp } from "lucide-react";
import type { TargetType } from "@prisma/client";
import { getSocialCounts, getViewerSocialState } from "@/services/social";
import { getOptionalUser } from "@/auth/guards";
import { toggleFavoriteAction, voteAction } from "@/server-actions/social";
import { cn } from "@/lib/utils";

interface Props {
  targetType: TargetType;
  targetId: string;
}

const pill =
  "inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-sm font-medium tabular-nums transition-all hover:-translate-y-0.5 hover:border-foreground/50 active:scale-95";

export async function SocialBar({ targetType, targetId }: Props) {
  const counts = await getSocialCounts({ type: targetType, id: targetId });
  const viewer = await getOptionalUser();
  const state = viewer
    ? await getViewerSocialState(viewer.id, { type: targetType, id: targetId })
    : { favorited: false, vote: null as "UP" | "DOWN" | null };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={toggleFavoriteAction} className="inline-flex">
        <input type="hidden" name="targetType" value={targetType} />
        <input type="hidden" name="targetId" value={targetId} />
        <button
          type="submit"
          className={cn(pill, state.favorited && "border-primary bg-primary text-primary-foreground hover:border-primary")}
          aria-label={state.favorited ? "Remove from favorites" : "Add to favorites"}
          aria-pressed={state.favorited}
        >
          <Heart className={cn("h-4 w-4", state.favorited && "fill-current")} />
          {counts.favorites}
        </button>
      </form>
      <div className="inline-flex items-center rounded-full border border-border bg-card p-1">
        <form action={voteAction} className="inline-flex">
          <input type="hidden" name="targetType" value={targetType} />
          <input type="hidden" name="targetId" value={targetId} />
          <input type="hidden" name="value" value="UP" />
          <button
            type="submit"
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm tabular-nums transition-colors hover:bg-muted",
              state.vote === "UP" && "bg-foreground text-background hover:bg-foreground",
            )}
            aria-label="Upvote"
            aria-pressed={state.vote === "UP"}
          >
            <ThumbsUp className="h-3.5 w-3.5" />
            {counts.upvotes}
          </button>
        </form>
        <form action={voteAction} className="inline-flex">
          <input type="hidden" name="targetType" value={targetType} />
          <input type="hidden" name="targetId" value={targetId} />
          <input type="hidden" name="value" value="DOWN" />
          <button
            type="submit"
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm tabular-nums transition-colors hover:bg-muted",
              state.vote === "DOWN" && "bg-foreground text-background hover:bg-foreground",
            )}
            aria-label="Downvote"
            aria-pressed={state.vote === "DOWN"}
          >
            <ThumbsDown className="h-3.5 w-3.5" />
            {counts.downvotes}
          </button>
        </form>
      </div>
    </div>
  );
}
