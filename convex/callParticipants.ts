import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUser } from "./lib/authz";
import {
  getActiveParticipants,
  isConnected,
  resolveCallScopeAccess,
} from "./lib/calls";

export const leave = mutation({
  args: { participantId: v.id("callParticipants") },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const participant = await ctx.db.get(args.participantId);
    if (participant === null) {
      return; // already gone — leaving is idempotent
    }
    if (participant.userId !== userId) {
      throw new Error("You can only leave a call as yourself");
    }
    if (participant.leftAt !== undefined) {
      return;
    }
    const now = Date.now();
    await ctx.db.patch(args.participantId, { leftAt: now });
    // End the call when no CONNECTED participant remains — a stale,
    // never-explicitly-left row does not keep it alive
    // (contracts/calls-signaling.md).
    const remaining = await getActiveParticipants(ctx, participant.callId);
    if (!remaining.some((p) => isConnected(p, now))) {
      await ctx.db.patch(participant.callId, { endedAt: now });
      for (const stale of remaining) {
        await ctx.db.patch(stale._id, { leftAt: now });
      }
    }
  },
});

export const heartbeat = mutation({
  args: { participantId: v.id("callParticipants") },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const participant = await ctx.db.get(args.participantId);
    if (participant === null || participant.userId !== userId) {
      throw new Error("Not a participant in this call");
    }
    if (participant.leftAt !== undefined) {
      // Removed from the server mid-call (FR-010), the channel was deleted
      // (FR-032), or the grace period expired — tell the client to stop.
      throw new Error("No longer in this call");
    }
    // Keeps lastSeenAt fresh; a client that stops beating for more than
    // the 10s window is treated as departed (FR-034, SC-010).
    await ctx.db.patch(args.participantId, { lastSeenAt: Date.now() });
  },
});

export const setMediaState = mutation({
  args: {
    participantId: v.id("callParticipants"),
    micOn: v.optional(v.boolean()),
    cameraOn: v.optional(v.boolean()),
    speaking: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const participant = await ctx.db.get(args.participantId);
    if (participant === null || participant.userId !== userId) {
      throw new Error("Not a participant in this call");
    }
    const patch: { micOn?: boolean; cameraOn?: boolean; speaking?: boolean } =
      {};
    if (args.micOn !== undefined) {
      patch.micOn = args.micOn;
    }
    if (args.cameraOn !== undefined) {
      patch.cameraOn = args.cameraOn;
    }
    if (args.speaking !== undefined) {
      patch.speaking = args.speaking;
    }
    await ctx.db.patch(args.participantId, patch);
  },
});

export const listForCall = query({
  args: { callId: v.id("calls") },
  handler: async (ctx, args) => {
    const call = await ctx.db.get(args.callId);
    if (call === null) {
      return []; // call gone — nothing to show
    }
    // Scope check, not participant check: server members see who's
    // connected to a voice channel without being in the call (FR-028).
    // Tolerant of a deleted scope (FR-032): return [] rather than throw
    // for a viewer still subscribed when the channel is deleted.
    const access = await resolveCallScopeAccess(
      ctx,
      call.scopeType,
      call.scopeId,
    );
    if (access === "gone") {
      return [];
    }
    const active = await getActiveParticipants(ctx, args.callId);
    const now = Date.now();
    const participants = [];
    for (const participant of active) {
      const user = await ctx.db.get(participant.userId);
      if (user === null) {
        continue;
      }
      participants.push({
        participantId: participant._id,
        userId: participant.userId,
        name: user.name,
        image: user.image,
        micOn: participant.micOn,
        cameraOn: participant.cameraOn,
        speaking: participant.speaking,
        connected: isConnected(participant, now),
      });
    }
    return participants;
  },
});
