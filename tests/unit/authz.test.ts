/**
 * Unit tests for convex/lib/authz.ts (constitution Principle VI).
 *
 * Runs against convex-test's simulated backend: t.run() provides a real
 * ctx (db + auth), and withIdentity() binds a Convex Auth-style identity
 * whose subject is `${userId}|${sessionId}` — the format getAuthUserId
 * parses.
 *
 * @vitest-environment edge-runtime
 */
import { describe, expect, test } from "vitest";
import { convexTest, type TestConvex } from "convex-test";
import schema from "../../convex/schema";
import {
  requireUser,
  requireServerMember,
  requireServerOwner,
  requireThreadParticipant,
  sharesContextWith,
} from "../../convex/lib/authz";
import type { Id } from "../../convex/_generated/dataModel";

// *.*s (not *.ts): the module map must include convex/_generated/*.js —
// convex-test locates the functions root by finding "_generated" in it.
const modules = import.meta.glob("../../convex/**/!(*.*.*)*.*s");

type T = TestConvex<typeof schema>;

function setup(): T {
  return convexTest(schema, modules);
}

async function createUser(t: T, name: string): Promise<Id<"users">> {
  return await t.run(async (ctx) => ctx.db.insert("users", { name }));
}

function asUser(t: T, userId: Id<"users">) {
  return t.withIdentity({ subject: `${userId}|test-session` });
}

async function createServer(
  t: T,
  ownerId: Id<"users">,
): Promise<Id<"servers">> {
  return await t.run(async (ctx) => {
    const serverId = await ctx.db.insert("servers", {
      name: "Test Server",
      ownerId,
      inviteCode: "test-invite",
      createdAt: Date.now(),
    });
    await ctx.db.insert("serverMembers", {
      serverId,
      userId: ownerId,
      joinedAt: Date.now(),
    });
    return serverId;
  });
}

async function addMember(t: T, serverId: Id<"servers">, userId: Id<"users">) {
  await t.run(async (ctx) => {
    await ctx.db.insert("serverMembers", {
      serverId,
      userId,
      joinedAt: Date.now(),
    });
  });
}

describe("requireUser", () => {
  test("throws when unauthenticated", async () => {
    const t = setup();
    await expect(t.run(async (ctx) => requireUser(ctx))).rejects.toThrow(
      "Not authenticated",
    );
  });

  test("returns the caller's user ID when authenticated", async () => {
    const t = setup();
    const alice = await createUser(t, "Alice");
    const result = await asUser(t, alice).run(async (ctx) =>
      requireUser(ctx),
    );
    expect(result).toBe(alice);
  });
});

describe("requireServerMember", () => {
  test("passes for a member, throws for a non-member", async () => {
    const t = setup();
    const alice = await createUser(t, "Alice");
    const bob = await createUser(t, "Bob");
    const serverId = await createServer(t, alice);

    await expect(
      asUser(t, alice).run(async (ctx) => requireServerMember(ctx, serverId)),
    ).resolves.toBe(alice);
    await expect(
      asUser(t, bob).run(async (ctx) => requireServerMember(ctx, serverId)),
    ).rejects.toThrow("Not a member of this server");
  });
});

describe("requireServerOwner", () => {
  test("passes for the owner, throws for a plain member", async () => {
    const t = setup();
    const alice = await createUser(t, "Alice");
    const bob = await createUser(t, "Bob");
    const serverId = await createServer(t, alice);
    await addMember(t, serverId, bob);

    await expect(
      asUser(t, alice).run(async (ctx) => requireServerOwner(ctx, serverId)),
    ).resolves.toBe(alice);
    await expect(
      asUser(t, bob).run(async (ctx) => requireServerOwner(ctx, serverId)),
    ).rejects.toThrow("Only the server owner can do this");
  });
});

describe("requireThreadParticipant", () => {
  test("passes for both participants, throws for an outsider", async () => {
    const t = setup();
    const alice = await createUser(t, "Alice");
    const bob = await createUser(t, "Bob");
    const carol = await createUser(t, "Carol");
    const [userAId, userBId] = alice < bob ? [alice, bob] : [bob, alice];
    const threadId = await t.run(async (ctx) =>
      ctx.db.insert("directMessageThreads", {
        userAId,
        userBId,
        createdAt: Date.now(),
      }),
    );

    await expect(
      asUser(t, alice).run(async (ctx) =>
        requireThreadParticipant(ctx, threadId),
      ),
    ).resolves.toBe(alice);
    await expect(
      asUser(t, bob).run(async (ctx) =>
        requireThreadParticipant(ctx, threadId),
      ),
    ).resolves.toBe(bob);
    await expect(
      asUser(t, carol).run(async (ctx) =>
        requireThreadParticipant(ctx, threadId),
      ),
    ).rejects.toThrow("Not a participant in this conversation");
  });
});

describe("sharesContextWith", () => {
  test("allows self, shared-server members, and DM partners; drops strangers", async () => {
    const t = setup();
    const alice = await createUser(t, "Alice");
    const bob = await createUser(t, "Bob"); // shares a server with Alice
    const carol = await createUser(t, "Carol"); // no shared context
    const dave = await createUser(t, "Dave"); // shares a DM thread with Alice

    const serverId = await createServer(t, alice);
    await addMember(t, serverId, bob);

    const [userAId, userBId] = alice < dave ? [alice, dave] : [dave, alice];
    await t.run(async (ctx) => {
      await ctx.db.insert("directMessageThreads", {
        userAId,
        userBId,
        createdAt: Date.now(),
      });
    });

    const allowed = await asUser(t, alice).run(async (ctx) =>
      sharesContextWith(ctx, [alice, bob, carol, dave]),
    );
    expect(allowed).toContain(alice);
    expect(allowed).toContain(bob);
    expect(allowed).toContain(dave);
    expect(allowed).not.toContain(carol);
  });

  test("allows two users connected to the same active call", async () => {
    const t = setup();
    const alice = await createUser(t, "Alice");
    const eve = await createUser(t, "Eve");
    // A call needs a scope; a voice channel needs a server.
    await t.run(async (ctx) => {
      const serverId = await ctx.db.insert("servers", {
        name: "S",
        ownerId: alice,
        inviteCode: "x",
        createdAt: Date.now(),
      });
      const channelId = await ctx.db.insert("channels", {
        serverId,
        name: "voice",
        type: "voice",
        createdAt: Date.now(),
      });
      const callId = await ctx.db.insert("calls", {
        scopeType: "channel",
        scopeId: channelId,
        startedAt: Date.now(),
      });
      for (const userId of [alice, eve]) {
        await ctx.db.insert("callParticipants", {
          callId,
          userId,
          joinedAt: Date.now(),
          micOn: true,
          cameraOn: true,
          speaking: false,
          lastSeenAt: Date.now(),
        });
      }
    });

    const allowed = await asUser(t, alice).run(async (ctx) =>
      sharesContextWith(ctx, [eve]),
    );
    expect(allowed).toContain(eve);
  });
});
