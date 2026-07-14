import { v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireUser } from "./lib/authz";

// WebRTC signaling relay (research.md §5): rows are written by the sender,
// delivered reactively to the recipient's listForCurrentUser subscription,
// and deleted by the recipient after applying the payload (consume).
//
// The "active row" checks below use leftAt only — deliberately NOT the
// 10s connected window — so a participant inside their reconnect grace
// period can still exchange the ICE-restart signaling needed to recover
// (research.md §7 / FR-034).

async function getActiveParticipantRow(
  ctx: QueryCtx,
  callId: Id<"calls">,
  userId: Id<"users">,
): Promise<Doc<"callParticipants"> | null> {
  return await ctx.db
    .query("callParticipants")
    .withIndex("by_call_and_user", (q) =>
      q.eq("callId", callId).eq("userId", userId),
    )
    .filter((q) => q.eq(q.field("leftAt"), undefined))
    .unique();
}

export const send = mutation({
  args: {
    callId: v.id("calls"),
    toUserId: v.id("users"),
    kind: v.union(
      v.literal("offer"),
      v.literal("answer"),
      v.literal("ice-candidate"),
    ),
    payload: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const sender = await getActiveParticipantRow(ctx, args.callId, userId);
    if (sender === null) {
      throw new Error("Not an active participant in this call");
    }
    const recipient = await getActiveParticipantRow(
      ctx,
      args.callId,
      args.toUserId,
    );
    if (recipient === null) {
      throw new Error("The recipient is not an active participant in this call");
    }
    await ctx.db.insert("signals", {
      callId: args.callId,
      fromUserId: userId,
      toUserId: args.toUserId,
      kind: args.kind,
      payload: args.payload,
      createdAt: Date.now(),
    });
  },
});

export const listForCurrentUser = query({
  args: { callId: v.id("calls") },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const me = await getActiveParticipantRow(ctx, args.callId, userId);
    if (me === null) {
      throw new Error("Not an active participant in this call");
    }
    // Index order (by_recipient + _creationTime) preserves per-sender
    // ordering, so offers arrive before their trailing ICE candidates.
    const rows = await ctx.db
      .query("signals")
      .withIndex("by_recipient", (q) =>
        q.eq("toUserId", userId).eq("callId", args.callId),
      )
      .collect();
    return rows.map((row) => ({
      _id: row._id,
      fromUserId: row.fromUserId,
      kind: row.kind,
      payload: row.payload,
    }));
  },
});

export const consume = mutation({
  args: { signalId: v.id("signals") },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const signal = await ctx.db.get(args.signalId);
    if (signal === null) {
      return; // already consumed — idempotent
    }
    if (signal.toUserId !== userId) {
      throw new Error("Only the recipient can consume a signal");
    }
    await ctx.db.delete(args.signalId);
  },
});
