import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireServerMember, requireServerOwner } from "./lib/authz";
import { deleteChannelAndContents } from "./lib/channels";

const MAX_CHANNEL_NAME_LENGTH = 100;

function validateChannelName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    throw new Error("Channel name cannot be empty");
  }
  if (trimmed.length > MAX_CHANNEL_NAME_LENGTH) {
    throw new Error(
      `Channel name must be ${MAX_CHANNEL_NAME_LENGTH} characters or fewer`,
    );
  }
  return trimmed;
}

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

export const create = mutation({
  args: {
    serverId: v.id("servers"),
    name: v.string(),
    type: v.union(v.literal("text"), v.literal("voice")),
  },
  handler: async (ctx, args) => {
    await requireServerOwner(ctx, args.serverId);
    await ctx.db.insert("channels", {
      serverId: args.serverId,
      name: validateChannelName(args.name),
      type: args.type,
      createdAt: Date.now(),
    });
  },
});

export const rename = mutation({
  args: { channelId: v.id("channels"), name: v.string() },
  handler: async (ctx, args) => {
    const channel = await ctx.db.get(args.channelId);
    if (channel === null) {
      throw new Error("Channel not found");
    }
    await requireServerOwner(ctx, channel.serverId);
    await ctx.db.patch(args.channelId, {
      name: validateChannelName(args.name),
    });
  },
});

export const deleteChannel = mutation({
  args: { channelId: v.id("channels") },
  handler: async (ctx, args) => {
    const channel = await ctx.db.get(args.channelId);
    if (channel === null) {
      return; // already gone — idempotent
    }
    await requireServerOwner(ctx, channel.serverId);
    // FR-014 (messages) + FR-032 (active call, for voice) cascade.
    await deleteChannelAndContents(ctx, channel, Date.now());
  },
});
