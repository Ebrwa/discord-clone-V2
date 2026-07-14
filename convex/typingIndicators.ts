import { v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireServerMember, requireThreadParticipant } from "./lib/authz";

// A typing row older than this no longer counts as "typing" (research.md
// §4). Server-side filtering handles the bulk; the TypingIndicator
// component also re-filters on a local tick so an indicator expires
// visually even when no further writes arrive to re-run the query.
export const TYPING_WINDOW_MS = 5_000;

// Generic over both scopes from the start (tasks.md T021) so User Story 3
// reuses this module unchanged for DM threads.
const scopeArgs = {
  scopeType: v.union(v.literal("channel"), v.literal("thread")),
  scopeId: v.union(v.id("channels"), v.id("directMessageThreads")),
};

async function requireScopeAccess(
  ctx: QueryCtx,
  scopeType: "channel" | "thread",
  scopeId: Id<"channels"> | Id<"directMessageThreads">,
): Promise<Id<"users">> {
  if (scopeType === "channel") {
    const channel = await ctx.db.get(scopeId as Id<"channels">);
    if (channel === null) {
      throw new Error("Channel not found");
    }
    return await requireServerMember(ctx, channel.serverId);
  }
  return await requireThreadParticipant(
    ctx,
    scopeId as Id<"directMessageThreads">,
  );
}

export const setTyping = mutation({
  args: scopeArgs,
  handler: async (ctx, args) => {
    const userId = await requireScopeAccess(ctx, args.scopeType, args.scopeId);
    const existing = await ctx.db
      .query("typingIndicators")
      .withIndex("by_scope_and_user", (q) =>
        q
          .eq("scopeType", args.scopeType)
          .eq("scopeId", args.scopeId)
          .eq("userId", userId),
      )
      .unique();
    if (existing !== null) {
      await ctx.db.patch(existing._id, { lastTypingAt: Date.now() });
    } else {
      await ctx.db.insert("typingIndicators", {
        scopeType: args.scopeType,
        scopeId: args.scopeId,
        userId,
        lastTypingAt: Date.now(),
      });
    }
  },
});

export const listForScope = query({
  args: scopeArgs,
  handler: async (ctx, args) => {
    const callerId = await requireScopeAccess(
      ctx,
      args.scopeType,
      args.scopeId,
    );
    const rows = await ctx.db
      .query("typingIndicators")
      .withIndex("by_scope", (q) =>
        q.eq("scopeType", args.scopeType).eq("scopeId", args.scopeId),
      )
      .collect();
    const now = Date.now();
    const typing = [];
    for (const row of rows) {
      if (row.userId === callerId) {
        continue;
      }
      if (now - row.lastTypingAt >= TYPING_WINDOW_MS) {
        continue;
      }
      const user = await ctx.db.get(row.userId);
      if (user !== null) {
        // lastTypingAt is included (beyond the contract's {userId, name})
        // so the client can expire entries on a local tick — see the
        // TYPING_WINDOW_MS note above.
        typing.push({
          userId: row.userId,
          name: user.name,
          lastTypingAt: row.lastTypingAt,
        });
      }
    }
    return typing;
  },
});
