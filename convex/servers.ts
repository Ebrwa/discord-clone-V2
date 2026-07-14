import { v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { requireServerOwner, requireUser } from "./lib/authz";
import { deleteChannelAndContents } from "./lib/channels";

// US1 scope: create, getInviteCode, regenerateInvite, listForCurrentUser.
// rename/deleteServer arrive with User Story 4 (T042).

const MAX_SERVER_NAME_LENGTH = 100;

// 16 chars over a 36-symbol alphabet ≈ 82 bits — collisions are checked
// against by_invite_code anyway (data-model.md: "unique" indexes are
// enforced by check-then-write, not by Convex).
function generateInviteCode(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let code = "";
  for (let i = 0; i < 16; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

async function uniqueInviteCode(ctx: MutationCtx): Promise<string> {
  for (;;) {
    const code = generateInviteCode();
    const existing = await ctx.db
      .query("servers")
      .withIndex("by_invite_code", (q) => q.eq("inviteCode", code))
      .unique();
    if (existing === null) {
      return code;
    }
  }
}

function validateServerName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    throw new Error("Server name cannot be empty");
  }
  if (trimmed.length > MAX_SERVER_NAME_LENGTH) {
    throw new Error(
      `Server name must be ${MAX_SERVER_NAME_LENGTH} characters or fewer`,
    );
  }
  return trimmed;
}

export const create = mutation({
  args: {
    name: v.string(),
    imageUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const name = validateServerName(args.name);
    const now = Date.now();
    // Atomic per contracts/servers.md: server + owner membership + default
    // #general channel + invite code, all in one mutation (FR-004, FR-005).
    const serverId = await ctx.db.insert("servers", {
      name,
      ...(args.imageUrl !== undefined ? { imageUrl: args.imageUrl } : {}),
      ownerId: userId,
      inviteCode: await uniqueInviteCode(ctx),
      createdAt: now,
    });
    await ctx.db.insert("serverMembers", {
      serverId,
      userId,
      joinedAt: now,
    });
    await ctx.db.insert("channels", {
      serverId,
      name: "general",
      type: "text",
      createdAt: now,
    });
    return serverId;
  },
});

export const rename = mutation({
  args: { serverId: v.id("servers"), name: v.string() },
  handler: async (ctx, args) => {
    await requireServerOwner(ctx, args.serverId);
    await ctx.db.patch(args.serverId, { name: validateServerName(args.name) });
  },
});

export const deleteServer = mutation({
  args: { serverId: v.id("servers") },
  handler: async (ctx, args) => {
    await requireServerOwner(ctx, args.serverId);
    const now = Date.now();
    // Cascade (FR-031, contracts/servers.md): every channel and its
    // messages/typing/active-call, then all memberships, then the server.
    const channels = await ctx.db
      .query("channels")
      .withIndex("by_server", (q) => q.eq("serverId", args.serverId))
      .collect();
    for (const channel of channels) {
      await deleteChannelAndContents(ctx, channel, now);
    }
    const memberships = await ctx.db
      .query("serverMembers")
      .withIndex("by_server", (q) => q.eq("serverId", args.serverId))
      .collect();
    for (const membership of memberships) {
      await ctx.db.delete(membership._id);
    }
    await ctx.db.delete(args.serverId);
  },
});

export const getInviteCode = query({
  args: { serverId: v.id("servers") },
  handler: async (ctx, args) => {
    // Owner-only (FR-006): members receive the link out-of-band, by the
    // owner sharing it (contracts/servers.md).
    await requireServerOwner(ctx, args.serverId);
    const server = await ctx.db.get(args.serverId);
    if (server === null) {
      throw new Error("Server not found");
    }
    return { inviteCode: server.inviteCode };
  },
});

export const regenerateInvite = mutation({
  args: { serverId: v.id("servers") },
  handler: async (ctx, args) => {
    await requireServerOwner(ctx, args.serverId);
    const inviteCode = await uniqueInviteCode(ctx);
    // Overwriting the field is what invalidates the previous link (FR-007) —
    // by_invite_code lookups for the old code simply stop resolving.
    await ctx.db.patch(args.serverId, { inviteCode });
    return { inviteCode };
  },
});

export const listForCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    const memberships = await ctx.db
      .query("serverMembers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    const servers = [];
    for (const membership of memberships) {
      const server = await ctx.db.get(membership.serverId);
      if (server !== null) {
        servers.push({
          _id: server._id,
          name: server.name,
          imageUrl: server.imageUrl,
        });
      }
    }
    return servers;
  },
});
