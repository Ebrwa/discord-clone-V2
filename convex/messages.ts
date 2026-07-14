import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireServerMember, requireUser } from "./lib/authz";

// Spec Assumptions: plain text only, with a reasonable length limit.
const MAX_MESSAGE_LENGTH = 4000;

function validateContent(content: string): string {
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    throw new Error("Message cannot be empty");
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    throw new Error(
      `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer`,
    );
  }
  return trimmed;
}

async function clearTypingRow(
  ctx: MutationCtx,
  channelId: Id<"channels">,
  userId: Id<"users">,
) {
  // FR-020: the typing indicator clears when the message is sent. Deleting
  // the row here (inside the send mutation) makes the clear reactive and
  // instant for every viewer.
  const typingRow = await ctx.db
    .query("typingIndicators")
    .withIndex("by_scope_and_user", (q) =>
      q.eq("scopeType", "channel").eq("scopeId", channelId).eq("userId", userId),
    )
    .unique();
  if (typingRow !== null) {
    await ctx.db.delete(typingRow._id);
  }
}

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
    const content = validateContent(args.content);
    const messageId = await ctx.db.insert("messages", {
      channelId: args.channelId,
      authorId: userId,
      content,
      createdAt: Date.now(),
    });
    await clearTypingRow(ctx, args.channelId, userId);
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
      content: validateContent(args.content),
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
      throw new Error("Channel not found");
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
