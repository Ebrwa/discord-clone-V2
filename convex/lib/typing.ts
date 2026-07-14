import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

/**
 * Clears the caller's typing indicator for a scope (channel or thread).
 * Called inside the send mutations so the "X is typing…" indicator
 * disappears the instant a message is sent (FR-020), for both channels
 * and DMs.
 */
export async function clearTypingRow(
  ctx: MutationCtx,
  scopeType: "channel" | "thread",
  scopeId: Id<"channels"> | Id<"directMessageThreads">,
  userId: Id<"users">,
): Promise<void> {
  const row = await ctx.db
    .query("typingIndicators")
    .withIndex("by_scope_and_user", (q) =>
      q.eq("scopeType", scopeType).eq("scopeId", scopeId).eq("userId", userId),
    )
    .unique();
  if (row !== null) {
    await ctx.db.delete(row._id);
  }
}
