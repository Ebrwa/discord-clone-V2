import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUser } from "./lib/authz";
import {
  CALL_MAX_PARTICIPANTS,
  getActiveParticipants,
  isConnected,
  requireCallScopeAccess,
  resolveCallScopeAccess,
} from "./lib/calls";

const scopeArgs = {
  scopeType: v.union(v.literal("channel"), v.literal("thread")),
  scopeId: v.union(v.id("channels"), v.id("directMessageThreads")),
};

export const join = mutation({
  args: scopeArgs,
  handler: async (ctx, args) => {
    await requireCallScopeAccess(ctx, args.scopeType, args.scopeId);
    const userId = await requireUser(ctx);
    const now = Date.now();

    // Step 1 (contracts/calls-signaling.md): find the active call; if it
    // exists but nobody is connected anymore (everyone left explicitly or
    // went stale past the grace period), lazily close the zombie and
    // proceed as if no call existed — no scheduled cleanup job.
    let call = await ctx.db
      .query("calls")
      .withIndex("by_scope_active", (q) =>
        q
          .eq("scopeType", args.scopeType)
          .eq("scopeId", args.scopeId)
          .eq("endedAt", undefined),
      )
      .unique();
    if (call !== null) {
      const active = await getActiveParticipants(ctx, call._id);
      if (!active.some((p) => isConnected(p, now))) {
        await ctx.db.patch(call._id, { endedAt: now });
        for (const stale of active) {
          await ctx.db.patch(stale._id, { leftAt: now });
        }
        call = null;
      }
    }

    if (call !== null) {
      const active = await getActiveParticipants(ctx, call._id);
      const mine = active.find((p) => p.userId === userId);
      if (mine !== undefined && isConnected(mine, now)) {
        // Step 2: idempotent — a refresh/double-click while already
        // connected returns the existing row untouched (no micOn/cameraOn
        // reset, no peer-connection churn for the other participants).
        return { callId: call._id, participantId: mine._id };
      }
      if (mine !== undefined) {
        // Stale row past the grace period: FR-034 says they're treated as
        // departed — close it out and fall through to a fresh join.
        await ctx.db.patch(mine._id, { leftAt: now });
      }
      // Step 3: fullness counts CONNECTED rows, not raw leftAt-null rows,
      // so a crashed tab can't occupy a slot forever (FR-024).
      const connectedCount = active.filter(
        (p) => p.userId !== userId && isConnected(p, now),
      ).length;
      if (connectedCount >= CALL_MAX_PARTICIPANTS) {
        throw new Error("Call is full");
      }
    }

    // Step 4: leave any other active call first (spec Assumption: one
    // call per user), then create the call (if needed) and our row.
    const otherParticipations = await ctx.db
      .query("callParticipants")
      .withIndex("by_user_active", (q) =>
        q.eq("userId", userId).eq("leftAt", undefined),
      )
      .collect();
    for (const participation of otherParticipations) {
      if (call === null || participation.callId !== call._id) {
        await ctx.db.patch(participation._id, { leftAt: now });
      }
    }

    const callId =
      call?._id ??
      (await ctx.db.insert("calls", {
        scopeType: args.scopeType,
        scopeId: args.scopeId,
        startedAt: now,
      }));
    const participantId = await ctx.db.insert("callParticipants", {
      callId,
      userId,
      joinedAt: now,
      micOn: true,
      cameraOn: true,
      speaking: false,
      lastSeenAt: now,
    });
    return { callId, participantId };
  },
});

export const getActiveForScope = query({
  args: scopeArgs,
  handler: async (ctx, args) => {
    // Tolerant: a deleted voice channel (FR-032) yields null, not a throw,
    // for members still subscribed to its "who's connected" indicator.
    const access = await resolveCallScopeAccess(
      ctx,
      args.scopeType,
      args.scopeId,
    );
    if (access === "gone") {
      return null;
    }
    const call = await ctx.db
      .query("calls")
      .withIndex("by_scope_active", (q) =>
        q
          .eq("scopeType", args.scopeType)
          .eq("scopeId", args.scopeId)
          .eq("endedAt", undefined),
      )
      .unique();
    return call === null ? null : { callId: call._id };
  },
});
