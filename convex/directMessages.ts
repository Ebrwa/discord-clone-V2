import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query } from "./_generated/server";
import { requireThreadParticipant, requireUser } from "./lib/authz";
import { validateMessageContent } from "./lib/messageContent";
import { clearTypingRow } from "./lib/typing";

// Mirrors convex/messages.ts (contracts/direct-messages.md: "same shape,
// validation, and author-only edit/delete rules"), differing only in
// scoping by threadId with requireThreadParticipant instead of
// requireServerMember. FR-033: access is gated purely on thread
// participancy, which never changes — no shared-server re-check here.

export const send = mutation({
  args: {
    threadId: v.id("directMessageThreads"),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await requireThreadParticipant(ctx, args.threadId);
    const content = validateMessageContent(args.content);
    const messageId = await ctx.db.insert("directMessages", {
      threadId: args.threadId,
      authorId: userId,
      content,
      createdAt: Date.now(),
    });
    await clearTypingRow(ctx, "thread", args.threadId, userId);
    return messageId;
  },
});

export const edit = mutation({
  args: {
    messageId: v.id("directMessages"),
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
  args: { messageId: v.id("directMessages") },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const message = await ctx.db.get(args.messageId);
    if (message === null) {
      return; // already gone — idempotent
    }
    if (message.authorId !== userId) {
      throw new Error("Only the author can delete a message");
    }
    await ctx.db.delete(args.messageId);
  },
});

export const list = query({
  args: {
    threadId: v.id("directMessageThreads"),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireThreadParticipant(ctx, args.threadId);
    return await ctx.db
      .query("directMessages")
      .withIndex("by_thread_and_time", (q) => q.eq("threadId", args.threadId))
      .order("desc")
      .paginate(args.paginationOpts);
  },
});
