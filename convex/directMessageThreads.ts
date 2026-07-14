import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireUser } from "./lib/authz";

// Canonical pair ordering (data-model.md): the lower ID is always userAId,
// so by_pair yields at most one thread per pair regardless of who opens it.
function orderPair(
  a: Id<"users">,
  b: Id<"users">,
): { userAId: Id<"users">; userBId: Id<"users"> } {
  return a < b ? { userAId: a, userBId: b } : { userAId: b, userBId: a };
}

export const openOrGet = mutation({
  args: { otherUserId: v.id("users") },
  handler: async (ctx, args) => {
    const callerId = await requireUser(ctx);
    if (args.otherUserId === callerId) {
      throw new Error("You cannot open a direct message with yourself");
    }
    const { userAId, userBId } = orderPair(callerId, args.otherUserId);

    const existing = await ctx.db
      .query("directMessageThreads")
      .withIndex("by_pair", (q) =>
        q.eq("userAId", userAId).eq("userBId", userBId),
      )
      .unique();
    if (existing !== null) {
      // FR-033: an existing thread is returned unconditionally — the
      // shared-server requirement is NOT re-checked after creation.
      return existing._id;
    }

    // FR-021: creating a NEW thread requires a shared server at this moment.
    const callerMemberships = await ctx.db
      .query("serverMembers")
      .withIndex("by_user", (q) => q.eq("userId", callerId))
      .collect();
    let shareServer = false;
    for (const membership of callerMemberships) {
      const otherMembership = await ctx.db
        .query("serverMembers")
        .withIndex("by_server_and_user", (q) =>
          q.eq("serverId", membership.serverId).eq("userId", args.otherUserId),
        )
        .unique();
      if (otherMembership !== null) {
        shareServer = true;
        break;
      }
    }
    if (!shareServer) {
      throw new Error(
        "You can only message someone you share a server with",
      );
    }

    return await ctx.db.insert("directMessageThreads", {
      userAId,
      userBId,
      createdAt: Date.now(),
    });
  },
});

export const listForCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    // A thread has the caller as either userAId or userBId; union the two
    // indexed lookups (a pair is stored once, so no dedup needed).
    const asA = await ctx.db
      .query("directMessageThreads")
      .withIndex("by_user_a", (q) => q.eq("userAId", userId))
      .collect();
    const asB = await ctx.db
      .query("directMessageThreads")
      .withIndex("by_user_b", (q) => q.eq("userBId", userId))
      .collect();

    const threads = [];
    for (const thread of [...asA, ...asB]) {
      const otherId =
        thread.userAId === userId ? thread.userBId : thread.userAId;
      const other = await ctx.db.get(otherId);
      if (other === null) {
        continue;
      }
      // lastMessageAt drives recency ordering; falls back to thread
      // creation for an empty conversation.
      const latest = await ctx.db
        .query("directMessages")
        .withIndex("by_thread_and_time", (q) => q.eq("threadId", thread._id))
        .order("desc")
        .first();
      threads.push({
        _id: thread._id,
        otherUser: { _id: other._id, name: other.name, image: other.image },
        lastMessageAt: latest?.createdAt ?? thread.createdAt,
      });
    }
    threads.sort((a, b) => b.lastMessageAt - a.lastMessageAt);
    return threads;
  },
});
