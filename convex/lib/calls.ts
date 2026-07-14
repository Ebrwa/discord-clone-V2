import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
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
 * voice channel), thread participancy for DM calls.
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
