import Link from "next/link";
import type { TargetType } from "@prisma/client";
import { listComments, type CommentNode } from "@/services/comments";
import { getOptionalUser } from "@/auth/guards";
import {
  createCommentAction,
  deleteCommentAction,
} from "@/server-actions/social";
import { Button } from "@/ui/button";

interface Props {
  targetType: TargetType;
  targetId: string;
}

export async function CommentSection({ targetType, targetId }: Props) {
  const [viewer, comments] = await Promise.all([
    getOptionalUser(),
    listComments({ type: targetType, id: targetId }),
  ]);

  return (
    <section className="space-y-4">
      <h2 className="flex items-baseline gap-2 font-serif text-3xl">
        Comments <span className="font-sans text-sm tabular-nums text-muted-foreground">{flatCount(comments)}</span>
      </h2>

      {viewer ? (
        <form action={createCommentAction} className="space-y-2 rounded-3xl border border-border bg-card p-2 shadow-soft focus-within:border-primary">
          <input type="hidden" name="targetType" value={targetType} />
          <input type="hidden" name="targetId" value={targetId} />
          <textarea
            name="body"
            required
            maxLength={2000}
            rows={2}
            placeholder="Say something kind (or useful)…"
            className="w-full resize-none bg-transparent px-3 pt-2 text-sm outline-none placeholder:text-muted-foreground"
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm">
              Post
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">
          <Link className="font-semibold text-primary underline-offset-4 hover:underline" href="/login">
            Sign in
          </Link>{" "}
          to comment.
        </p>
      )}

      {comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No comments yet.</p>
      ) : (
        <ul className="space-y-3">
          {comments.map((c) => (
            <CommentItem
              key={c.id}
              node={c}
              viewerId={viewer?.id ?? null}
              isAdmin={viewer?.role === "ADMIN"}
              targetType={targetType}
              targetId={targetId}
              depth={0}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function flatCount(nodes: CommentNode[]): number {
  return nodes.reduce((sum, n) => sum + 1 + flatCount(n.replies), 0);
}

function CommentItem({
  node,
  viewerId,
  isAdmin,
  targetType,
  targetId,
  depth,
}: {
  node: CommentNode;
  viewerId: string | null;
  isAdmin: boolean;
  targetType: TargetType;
  targetId: string;
  depth: number;
}) {
  const canDelete = viewerId && (viewerId === node.user.id || isAdmin) && !node.deletedAt;
  return (
    <li className={depth > 0 ? "ml-5 border-l-2 border-border pl-4" : ""}>
      <div className="flex gap-3 text-sm">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted font-serif text-base" aria-hidden>
          {(node.user.handle ?? node.user.name ?? "?").slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-card px-3.5 py-2.5 shadow-soft">
        <header className="mb-1 flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {node.user.handle ? (
              <Link href={`/u/${node.user.handle}`} className="font-semibold text-foreground hover:text-primary">
                @{node.user.handle}
              </Link>
            ) : (
              node.user.name ?? "anonymous"
            )}{" "}
            ·{" "}
            {new Intl.DateTimeFormat(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(node.createdAt)}
          </span>
          {canDelete ? (
            <form action={deleteCommentAction} className="inline-flex">
              <input type="hidden" name="commentId" value={node.id} />
              <input type="hidden" name="targetType" value={targetType} />
              <input type="hidden" name="targetId" value={targetId} />
              <button type="submit" className="text-xs text-muted-foreground hover:text-destructive">
                delete
              </button>
            </form>
          ) : null}
        </header>
        <p className="whitespace-pre-wrap break-words">{node.body}</p>
        </div>
      </div>
      {node.replies.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {node.replies.map((r) => (
            <CommentItem
              key={r.id}
              node={r}
              viewerId={viewerId}
              isAdmin={isAdmin}
              targetType={targetType}
              targetId={targetId}
              depth={depth + 1}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
