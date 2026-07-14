import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireServerMember } from "./lib/authz";

// US1 scope: listForServer. create/rename/deleteChannel (owner-only
// channel management) arrive with User Story 4 (T043).

export const listForServer = query({
  args: { serverId: v.id("servers") },
  handler: async (ctx, args) => {
    await requireServerMember(ctx, args.serverId);
    const channels = await ctx.db
      .query("channels")
      .withIndex("by_server", (q) => q.eq("serverId", args.serverId))
      .collect();
    channels.sort((a, b) => a.createdAt - b.createdAt);
    return channels.map((channel) => ({
      _id: channel._id,
      name: channel.name,
      type: channel.type,
    }));
  },
});
