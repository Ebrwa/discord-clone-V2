import { getAuthUserId } from "@convex-dev/auth/server";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type Ctx = QueryCtx | MutationCtx;

// Matches the "connected" definition in contracts/calls-signaling.md: a
// call participant row counts as connected iff leftAt is unset AND the
// participant's liveness heartbeat is within the reconnect grace period.
export const CALL_CONNECTED_WINDOW_MS = 10_000;

/** Throws unless the request carries an authenticated Convex Auth session. */
export async function requireUser(ctx: Ctx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) {
    throw new Error("Not authenticated");
  }
  return userId;
}

/** Throws unless the caller is a member of the server. Returns the caller's user ID. */
export async function requireServerMember(
  ctx: Ctx,
  serverId: Id<"servers">,
): Promise<Id<"users">> {
  const userId = await requireUser(ctx);
  const membership = await ctx.db
    .query("serverMembers")
    .withIndex("by_server_and_user", (q) =>
      q.eq("serverId", serverId).eq("userId", userId),
    )
    .unique();
  if (membership === null) {
    throw new Error("Not a member of this server");
  }
  return userId;
}

/** Throws unless the caller owns the server. Returns the caller's user ID. */
export async function requireServerOwner(
  ctx: Ctx,
  serverId: Id<"servers">,
): Promise<Id<"users">> {
  const userId = await requireUser(ctx);
  const server = await ctx.db.get(serverId);
  if (server === null) {
    throw new Error("Server not found");
  }
  if (server.ownerId !== userId) {
    throw new Error("Only the server owner can do this");
  }
  return userId;
}

/** Throws unless the caller is one of the thread's two participants. Returns the caller's user ID. */
export async function requireThreadParticipant(
  ctx: Ctx,
  threadId: Id<"directMessageThreads">,
): Promise<Id<"users">> {
  const userId = await requireUser(ctx);
  const thread = await ctx.db.get(threadId);
  if (thread === null) {
    throw new Error("Conversation not found");
  }
  if (thread.userAId !== userId && thread.userBId !== userId) {
    throw new Error("Not a participant in this conversation");
  }
  return userId;
}

/**
 * FR-003 scoping for profile/presence reads (contracts/users-auth.md):
 * returns the subset of targetUserIds the caller shares context with —
 * a common server, an existing DM thread, or a currently-connected shared
 * call. IDs with no shared context are silently dropped, not an error.
 * The caller always shares context with themself.
 */
export async function sharesContextWith(
  ctx: Ctx,
  targetUserIds: Id<"users">[],
): Promise<Id<"users">[]> {
  const callerId = await requireUser(ctx);
  const targets = [...new Set(targetUserIds)];
  const allowed: Id<"users">[] = [];

  // Caller's server memberships and connected calls, fetched once and
  // reused across targets (indexed point reads per target below).
  const callerMemberships = await ctx.db
    .query("serverMembers")
    .withIndex("by_user", (q) => q.eq("userId", callerId))
    .collect();
  const callerServerIds = callerMemberships.map((m) => m.serverId);

  const now = Date.now();
  const callerParticipations = await ctx.db
    .query("callParticipants")
    .withIndex("by_user_active", (q) =>
      q.eq("userId", callerId).eq("leftAt", undefined),
    )
    .collect();
  const callerConnectedCallIds = callerParticipations
    .filter((p) => now - p.lastSeenAt <= CALL_CONNECTED_WINDOW_MS)
    .map((p) => p.callId);

  for (const targetId of targets) {
    if (targetId === callerId) {
      allowed.push(targetId);
      continue;
    }
    if (
      (await sharesServer(ctx, callerServerIds, targetId)) ||
      (await sharesDmThread(ctx, callerId, targetId)) ||
      (await sharesConnectedCall(ctx, callerConnectedCallIds, targetId, now))
    ) {
      allowed.push(targetId);
    }
  }
  return allowed;
}

async function sharesServer(
  ctx: Ctx,
  callerServerIds: Id<"servers">[],
  targetId: Id<"users">,
): Promise<boolean> {
  for (const serverId of callerServerIds) {
    const row = await ctx.db
      .query("serverMembers")
      .withIndex("by_server_and_user", (q) =>
        q.eq("serverId", serverId).eq("userId", targetId),
      )
      .unique();
    if (row !== null) {
      return true;
    }
  }
  return false;
}

async function sharesDmThread(
  ctx: Ctx,
  callerId: Id<"users">,
  targetId: Id<"users">,
): Promise<boolean> {
  // Canonical pair ordering (data-model.md): userAId < userBId.
  const [userAId, userBId] =
    callerId < targetId ? [callerId, targetId] : [targetId, callerId];
  const thread = await ctx.db
    .query("directMessageThreads")
    .withIndex("by_pair", (q) =>
      q.eq("userAId", userAId).eq("userBId", userBId),
    )
    .unique();
  return thread !== null;
}

async function sharesConnectedCall(
  ctx: Ctx,
  callerConnectedCallIds: Id<"calls">[],
  targetId: Id<"users">,
  now: number,
): Promise<boolean> {
  for (const callId of callerConnectedCallIds) {
    const row = await ctx.db
      .query("callParticipants")
      .withIndex("by_call_and_user", (q) =>
        q.eq("callId", callId).eq("userId", targetId),
      )
      .filter((q) => q.eq(q.field("leftAt"), undefined))
      .unique();
    if (row !== null && now - row.lastSeenAt <= CALL_CONNECTED_WINDOW_MS) {
      return true;
    }
  }
  return false;
}
