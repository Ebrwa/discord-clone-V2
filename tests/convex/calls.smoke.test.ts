/**
 * Join-call smoke test (constitution Principle VI — non-negotiable for
 * this flow). Drives the REAL join/leave/signal code path against
 * convex-test's simulated backend: servers.create → voice channel →
 * calls.join (idempotency, fullness, one-call-per-user) → signals relay →
 * leave. WebRTC media itself is out of scope here (no browser/devices);
 * the peer-connection logic is covered by tests/unit/webrtc.
 *
 * @vitest-environment edge-runtime
 */
import { describe, expect, test } from "vitest";
import { convexTest, type TestConvex } from "convex-test";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import type { Id } from "../../convex/_generated/dataModel";

const modules = import.meta.glob("../../convex/**/!(*.*.*)*.*s");

type T = TestConvex<typeof schema>;

async function createUser(t: T, name: string): Promise<Id<"users">> {
  return await t.run(async (ctx) => ctx.db.insert("users", { name }));
}

function asUser(t: T, userId: Id<"users">) {
  return t.withIdentity({ subject: `${userId}|test-session` });
}

// A server + a voice channel + N joined members; returns the voice
// channel id and the members' user ids.
async function setupVoiceChannel(t: T, memberCount: number) {
  const owner = await createUser(t, "Owner");
  const serverId = await asUser(t, owner).mutation(api.servers.create, {
    name: "Voice Server",
  });
  const invite = await asUser(t, owner).query(api.servers.getInviteCode, {
    serverId,
  });
  const members: Id<"users">[] = [owner];
  for (let i = 1; i < memberCount; i++) {
    const member = await createUser(t, `Member ${i}`);
    await asUser(t, member).mutation(api.serverMembers.joinByInvite, {
      inviteCode: invite.inviteCode,
    });
    members.push(member);
  }
  const channelId = await t.run(async (ctx) =>
    ctx.db.insert("channels", {
      serverId,
      name: "General Voice",
      type: "voice",
      createdAt: Date.now(),
    }),
  );
  return { serverId, channelId, members };
}

describe("join-call flow (smoke)", () => {
  test("two members join the same voice channel and share one call", async () => {
    const t = convexTest(schema, modules);
    const { channelId, members } = await setupVoiceChannel(t, 2);
    const [alice, bob] = members;

    const scope = { scopeType: "channel", scopeId: channelId } as const;
    const aliceJoin = await asUser(t, alice).mutation(api.calls.join, scope);
    const bobJoin = await asUser(t, bob).mutation(api.calls.join, scope);

    // Both landed in the SAME call (the second join reused Alice's call).
    expect(bobJoin.callId).toBe(aliceJoin.callId);

    const roster = await asUser(t, alice).query(
      api.callParticipants.listForCall,
      { callId: aliceJoin.callId },
    );
    expect(roster.filter((p) => p.connected)).toHaveLength(2);
    expect(roster.every((p) => p.micOn && p.cameraOn)).toBe(true);
  });

  test("join is idempotent while already connected", async () => {
    const t = convexTest(schema, modules);
    const { channelId, members } = await setupVoiceChannel(t, 1);
    const scope = { scopeType: "channel", scopeId: channelId } as const;

    const first = await asUser(t, members[0]).mutation(api.calls.join, scope);
    const second = await asUser(t, members[0]).mutation(api.calls.join, scope);
    expect(second.participantId).toBe(first.participantId);

    const roster = await asUser(t, members[0]).query(
      api.callParticipants.listForCall,
      { callId: first.callId },
    );
    expect(roster).toHaveLength(1);
  });

  test("rejects a fifth connected participant (FR-024)", async () => {
    const t = convexTest(schema, modules);
    const { channelId, members } = await setupVoiceChannel(t, 5);
    const scope = { scopeType: "channel", scopeId: channelId } as const;

    for (let i = 0; i < 4; i++) {
      await asUser(t, members[i]).mutation(api.calls.join, scope);
    }
    await expect(
      asUser(t, members[4]).mutation(api.calls.join, scope),
    ).rejects.toThrow("Call is full");
  });

  test("leaving ends the call once the last participant is gone", async () => {
    const t = convexTest(schema, modules);
    const { channelId, members } = await setupVoiceChannel(t, 1);
    const scope = { scopeType: "channel", scopeId: channelId } as const;

    const joined = await asUser(t, members[0]).mutation(api.calls.join, scope);
    await asUser(t, members[0]).mutation(api.callParticipants.leave, {
      participantId: joined.participantId,
    });

    const active = await asUser(t, members[0]).query(
      api.calls.getActiveForScope,
      scope,
    );
    expect(active).toBeNull();
  });

  test("signals relay only between active participants", async () => {
    const t = convexTest(schema, modules);
    const { channelId, members } = await setupVoiceChannel(t, 2);
    const [alice, bob] = members;
    const scope = { scopeType: "channel", scopeId: channelId } as const;

    const aliceJoin = await asUser(t, alice).mutation(api.calls.join, scope);
    await asUser(t, bob).mutation(api.calls.join, scope);

    await asUser(t, alice).mutation(api.signals.send, {
      callId: aliceJoin.callId,
      toUserId: bob,
      kind: "offer",
      payload: JSON.stringify({ type: "offer", sdp: "x" }),
    });

    const bobInbox = await asUser(t, bob).query(
      api.signals.listForCurrentUser,
      { callId: aliceJoin.callId },
    );
    expect(bobInbox).toHaveLength(1);
    expect(bobInbox[0]).toMatchObject({ fromUserId: alice, kind: "offer" });

    // Bob consumes it → removed from his inbox.
    await asUser(t, bob).mutation(api.signals.consume, {
      signalId: bobInbox[0]._id,
    });
    const afterConsume = await asUser(t, bob).query(
      api.signals.listForCurrentUser,
      { callId: aliceJoin.callId },
    );
    expect(afterConsume).toHaveLength(0);
  });

  test("a non-member cannot join the voice channel's call (Principle IV)", async () => {
    const t = convexTest(schema, modules);
    const { channelId } = await setupVoiceChannel(t, 1);
    const outsider = await createUser(t, "Outsider");
    await expect(
      asUser(t, outsider).mutation(api.calls.join, {
        scopeType: "channel",
        scopeId: channelId,
      }),
    ).rejects.toThrow("Not a member of this server");
  });
});
