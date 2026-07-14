import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query } from "./_generated/server";
import { requireServerMember, requireUser } from "./lib/authz";
import { validateMessageContent } from "./lib/messageContent";
import { clearTypingRow } from "./lib/typing";

export const send = mutation({
  args: {
    channelId: v.id("channels"),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    const channel = await ctx.db.get(args.channelId);
    if (channel === null) {
      throw new Error("Channel not found");
    }
    const userId = await requireServerMember(ctx, channel.serverId);
    if (channel.type !== "text") {
      throw new Error("Messages can only be sent in text channels");
    }
    const content = validateMessageContent(args.content);
    const messageId = await ctx.db.insert("messages", {
      channelId: args.channelId,
      authorId: userId,
      content,
      createdAt: Date.now(),
    });
    await clearTypingRow(ctx, "channel", args.channelId, userId);
    return messageId;
  },
});

export const edit = mutation({
  args: {
    messageId: v.id("messages"),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const message = await ctx.db.get(args.messageId);
    if (message === null) {
      throw new Error("Message not found");
    }
    if (message.authorId !== userId) {
      throw new Error("Only the author can edit a message");
    }
    await ctx.db.patch(args.messageId, {
      content: validateMessageContent(args.content),
      editedAt: Date.now(),
    });
  },
});

export const deleteMessage = mutation({
  args: { messageId: v.id("messages") },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const message = await ctx.db.get(args.messageId);
    if (message === null) {
      // Already gone — deleting is idempotent.
      return;
    }
    if (message.authorId !== userId) {
      throw new Error("Only the author can delete a message");
    }
    await ctx.db.delete(args.messageId);
  },
});

export const list = query({
  args: {
    channelId: v.id("channels"),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const channel = await ctx.db.get(args.channelId);
    if (channel === null) {
      // Tolerate a channel deleted out from under a subscribed viewer
      // (FR-014 cascade): return an empty page instead of throwing, so
      // the reactive query transitions cleanly rather than crashing.
      return { page: [], isDone: true, continueCursor: "" };
    }
    await requireServerMember(ctx, channel.serverId);
    // Newest-first (FR-019): the client renders in a column-reverse
    // container and loads older pages as the user scrolls up. Authors are
    // resolved client-side via users.getProfiles (tasks.md T023) — this
    // query intentionally returns only authorId.
    return await ctx.db
      .query("messages")
      .withIndex("by_channel_and_time", (q) =>
        q.eq("channelId", args.channelId),
      )
      .order("desc")
      .paginate(args.paginationOpts);
  },
});
