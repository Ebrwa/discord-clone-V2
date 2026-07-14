import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  requireServerMember,
  requireServerOwner,
  requireUser,
} from "./lib/authz";
import { removeUserFromServerCalls } from "./lib/calls";
import { ONLINE_WINDOW_MS } from "./presence";

// US1 scope: joinByInvite, leave, list. remove (owner kicking a member)
// arrives with User Story 4 (T044).

export const joinByInvite = mutation({
  args: { inviteCode: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const server = await ctx.db
      .query("servers")
      .withIndex("by_invite_code", (q) => q.eq("inviteCode", args.inviteCode))
      .unique();
    if (server === null) {
      // Covers both never-existed and regenerated (invalidated) codes —
      // a stale code simply no longer resolves (FR-007).
      throw new Error("Invalid invite");
    }
    const existing = await ctx.db
      .query("serverMembers")
      .withIndex("by_server_and_user", (q) =>
        q.eq("serverId", server._id).eq("userId", userId),
      )
      .unique();
    if (existing === null) {
      await ctx.db.insert("serverMembers", {
        serverId: server._id,
        userId,
        joinedAt: Date.now(),
      });
    }
    // No-op for existing members (contracts/servers.md) — makes the invite
    // landing page safe to retry (e.g. React StrictMode double-effects).
    return { serverId: server._id };
  },
});

export const leave = mutation({
  args: { serverId: v.id("servers") },
  handler: async (ctx, args) => {
    const userId = await requireServerMember(ctx, args.serverId);
    const server = await ctx.db.get(args.serverId);
    if (server === null) {
      throw new Error("Server not found");
    }
    if (server.ownerId === userId) {
      // FR-011 / Clarifications: the owner's only way out is deleting the
      // entire server (arrives with User Story 4).
      throw new Error(
        "The server owner cannot leave. Delete the server instead.",
      );
    }
    const membership = await ctx.db
      .query("serverMembers")
      .withIndex("by_server_and_user", (q) =>
        q.eq("serverId", args.serverId).eq("userId", userId),
      )
      .unique();
    if (membership !== null) {
      await ctx.db.delete(membership._id);
    }
  },
});

export const remove = mutation({
  args: { serverId: v.id("servers"), userId: v.id("users") },
  handler: async (ctx, args) => {
    await requireServerOwner(ctx, args.serverId);
    const server = await ctx.db.get(args.serverId);
    if (server === null) {
      throw new Error("Server not found");
    }
    if (args.userId === server.ownerId) {
      // The owner can't be removed (they'd orphan the server) — they
      // delete the server instead (FR-011 / deleteServer).
      throw new Error("The server owner cannot be removed");
    }
    const membership = await ctx.db
      .query("serverMembers")
      .withIndex("by_server_and_user", (q) =>
        q.eq("serverId", args.serverId).eq("userId", args.userId),
      )
      .unique();
    if (membership === null) {
      return; // not a member — nothing to do
    }
    await ctx.db.delete(membership._id);
    // FR-010: force-disconnect them from any of this server's calls.
    await removeUserFromServerCalls(ctx, args.serverId, args.userId, Date.now());
  },
});

export const list = query({
  args: { serverId: v.id("servers") },
  handler: async (ctx, args) => {
    await requireServerMember(ctx, args.serverId);
    const server = await ctx.db.get(args.serverId);
    if (server === null) {
      throw new Error("Server not found");
    }
    const memberships = await ctx.db
      .query("serverMembers")
      .withIndex("by_server", (q) => q.eq("serverId", args.serverId))
      .collect();
    const now = Date.now();
    const members = [];
    for (const membership of memberships) {
      const user = await ctx.db.get(membership.userId);
      if (user === null) {
        continue;
      }
      const presenceRow = await ctx.db
        .query("presence")
        .withIndex("by_user", (q) => q.eq("userId", membership.userId))
        .unique();
      members.push({
        userId: membership.userId,
        name: user.name,
        image: user.image,
        online:
          presenceRow !== null &&
          now - presenceRow.lastActiveAt < ONLINE_WINDOW_MS,
        isOwner: membership.userId === server.ownerId,
      });
    }
    // Stable, readable ordering for the sidebar: owner first, then by name.
    members.sort((a, b) => {
      if (a.isOwner !== b.isOwner) {
        return a.isOwner ? -1 : 1;
      }
      return (a.name ?? "").localeCompare(b.name ?? "");
    });
    return members;
  },
});
