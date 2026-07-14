import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUser, sharesContextWith } from "./lib/authz";

// A user is online while their last heartbeat is within this window
// (research.md §4). Staleness is computed at read time — no cleanup job.
export const ONLINE_WINDOW_MS = 30_000;

export const heartbeat = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    const existing = await ctx.db
      .query("presence")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
    if (existing !== null) {
      await ctx.db.patch(existing._id, { lastActiveAt: Date.now() });
    } else {
      await ctx.db.insert("presence", { userId, lastActiveAt: Date.now() });
    }
  },
});

export const getStatuses = query({
  args: { userIds: v.array(v.id("users")) },
  handler: async (ctx, args) => {
    // Same FR-003 scoping as users.getProfiles (contracts/users-auth.md).
    const allowedIds = await sharesContextWith(ctx, args.userIds);
    const now = Date.now();
    const statuses = [];
    for (const userId of allowedIds) {
      const row = await ctx.db
        .query("presence")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique();
      statuses.push({
        userId,
        online: row !== null && now - row.lastActiveAt < ONLINE_WINDOW_MS,
      });
    }
    return statuses;
  },
});
