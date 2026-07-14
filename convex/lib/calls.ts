import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import {
  CALL_CONNECTED_WINDOW_MS,
  requireServerMember,
  requireThreadParticipant,
} from "./authz";

export const CALL_MAX_PARTICIPANTS = 4;

export type CallScopeType = "channel" | "thread";
export type CallScopeId = Id<"channels"> | Id<"directMessageThreads">;

/**
 * The single "connected" definition used by BOTH the write side
 * (calls.join fullness/zombie checks) and the read side
 * (callParticipants.listForCall) — contracts/calls-signaling.md. A row
 * with leftAt unset but a stale heartbeat is in (or past) the 10s
 * reconnect grace period and does not count as connected.
 */
export function isConnected(
  participant: Doc<"callParticipants">,
  now: number,
): boolean {
  return (
    participant.leftAt === undefined &&
    now - participant.lastSeenAt <= CALL_CONNECTED_WINDOW_MS
  );
}

/** All rows for a call that haven't explicitly left (connected or in grace). */
export async function getActiveParticipants(
  ctx: QueryCtx,
  callId: Id<"calls">,
): Promise<Doc<"callParticipants">[]> {
  return await ctx.db
    .query("callParticipants")
    .withIndex("by_call", (q) => q.eq("callId", callId))
    .filter((q) => q.eq(q.field("leftAt"), undefined))
    .collect();
}

/**
 * Scope authorization for calls (contracts/calls-signaling.md): server
 * membership for voice channels (and the channel must actually be a
 * voice channel), thread participancy for DM calls. Throws on a missing
 * scope — used by mutations (you can't join a deleted channel).
 */
export async function requireCallScopeAccess(
  ctx: QueryCtx,
  scopeType: CallScopeType,
  scopeId: CallScopeId,
): Promise<Id<"users">> {
  if (scopeType === "channel") {
    const channel = await ctx.db.get(scopeId as Id<"channels">);
    if (channel === null) {
      throw new Error("Channel not found");
    }
    if (channel.type !== "voice") {
      throw new Error("Calls can only be hosted in voice channels");
    }
    return await requireServerMember(ctx, channel.serverId);
  }
  return await requireThreadParticipant(
    ctx,
    scopeId as Id<"directMessageThreads">,
  );
}

/**
 * Tolerant variant for read queries: returns "gone" instead of throwing
 * when the scope resource no longer exists, so a member subscribed to a
 * call whose voice channel was just deleted (FR-032) sees the call end
 * gracefully rather than a thrown query. Still throws on a genuine
 * forbidden access (resource exists, caller not allowed).
 */
export async function resolveCallScopeAccess(
  ctx: QueryCtx,
  scopeType: CallScopeType,
  scopeId: CallScopeId,
): Promise<Id<"users"> | "gone"> {
  if (scopeType === "channel") {
    const channel = await ctx.db.get(scopeId as Id<"channels">);
    if (channel === null || channel.type !== "voice") {
      return "gone";
    }
    return await requireServerMember(ctx, channel.serverId);
  }
  const thread = await ctx.db.get(scopeId as Id<"directMessageThreads">);
  if (thread === null) {
    return "gone";
  }
  return await requireThreadParticipant(
    ctx,
    scopeId as Id<"directMessageThreads">,
  );
}

/** Marks every active participant left and stamps endedAt (FR-032 cascade). */
export async function endCall(
  ctx: MutationCtx,
  callId: Id<"calls">,
  now: number,
): Promise<void> {
  const active = await getActiveParticipants(ctx, callId);
  for (const participant of active) {
    await ctx.db.patch(participant._id, { leftAt: now });
  }
  const call = await ctx.db.get(callId);
  if (call !== null && call.endedAt === undefined) {
    await ctx.db.patch(callId, { endedAt: now });
  }
}

/** Ends the active call (if any) hosted in a given scope. */
export async function endActiveCallForScope(
  ctx: MutationCtx,
  scopeType: CallScopeType,
  scopeId: CallScopeId,
  now: number,
): Promise<void> {
  const call = await ctx.db
    .query("calls")
    .withIndex("by_scope_active", (q) =>
      q
        .eq("scopeType", scopeType)
        .eq("scopeId", scopeId)
        .eq("endedAt", undefined),
    )
    .unique();
  if (call !== null) {
    await endCall(ctx, call._id, now);
  }
}

/**
 * Removes a user from any active call hosted by one of a server's
 * channels (FR-010: a removed member is force-disconnected). Ends a call
 * that this empties.
 */
export async function removeUserFromServerCalls(
  ctx: MutationCtx,
  serverId: Id<"servers">,
  userId: Id<"users">,
  now: number,
): Promise<void> {
  const channels = await ctx.db
    .query("channels")
    .withIndex("by_server", (q) => q.eq("serverId", serverId))
    .collect();
  const channelIds = new Set<string>(channels.map((c) => c._id));

  const participations = await ctx.db
    .query("callParticipants")
    .withIndex("by_user_active", (q) =>
      q.eq("userId", userId).eq("leftAt", undefined),
    )
    .collect();
  for (const participation of participations) {
    const call = await ctx.db.get(participation.callId);
    if (
      call !== null &&
      call.scopeType === "channel" &&
      channelIds.has(call.scopeId)
    ) {
      await ctx.db.patch(participation._id, { leftAt: now });
      const remaining = await getActiveParticipants(ctx, call._id);
      if (!remaining.some((p) => isConnected(p, now))) {
        await ctx.db.patch(call._id, { endedAt: now });
      }
    }
  }
}
