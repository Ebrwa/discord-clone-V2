/**
 * Send-message smoke test (constitution Principle VI — non-negotiable for
 * this flow). Drives the REAL code path end-to-end against convex-test's
 * simulated backend: servers.create → channels.listForServer →
 * messages.send / list / edit / deleteMessage, including the
 * authorization failure for a non-member.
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

const FIRST_PAGE = { numItems: 50, cursor: null };

describe("send-message flow (smoke)", () => {
  test("member sends, sees, edits, and deletes a message in #general", async () => {
    const t = convexTest(schema, modules);
    const alice = await createUser(t, "Alice");
    const asAlice = asUser(t, alice);

    // Real server creation: server + owner membership + default #general.
    const serverId = await asAlice.mutation(api.servers.create, {
      name: "Smoke Test Server",
    });
    const channels = await asAlice.query(api.channels.listForServer, {
      serverId,
    });
    expect(channels).toHaveLength(1);
    expect(channels[0]).toMatchObject({ name: "general", type: "text" });
    const channelId = channels[0]._id;

    // Send → appears in the newest-first feed with author/timestamp.
    const messageId = await asAlice.mutation(api.messages.send, {
      channelId,
      content: "hello world",
    });
    let page = await asAlice.query(api.messages.list, {
      channelId,
      paginationOpts: FIRST_PAGE,
    });
    expect(page.page).toHaveLength(1);
    expect(page.page[0]).toMatchObject({
      _id: messageId,
      authorId: alice,
      content: "hello world",
    });
    expect(page.page[0].editedAt).toBeUndefined();

    // Edit → content updates and the edited marker's timestamp is set.
    await asAlice.mutation(api.messages.edit, {
      messageId,
      content: "hello, world!",
    });
    page = await asAlice.query(api.messages.list, {
      channelId,
      paginationOpts: FIRST_PAGE,
    });
    expect(page.page[0].content).toBe("hello, world!");
    expect(page.page[0].editedAt).toBeTypeOf("number");

    // Delete → gone from the feed.
    await asAlice.mutation(api.messages.deleteMessage, { messageId });
    page = await asAlice.query(api.messages.list, {
      channelId,
      paginationOpts: FIRST_PAGE,
    });
    expect(page.page).toHaveLength(0);
  });

  test("messages are ordered newest-first", async () => {
    const t = convexTest(schema, modules);
    const alice = await createUser(t, "Alice");
    const asAlice = asUser(t, alice);
    const serverId = await asAlice.mutation(api.servers.create, {
      name: "Ordering Server",
    });
    const [channel] = await asAlice.query(api.channels.listForServer, {
      serverId,
    });

    await asAlice.mutation(api.messages.send, {
      channelId: channel._id,
      content: "first",
    });
    await asAlice.mutation(api.messages.send, {
      channelId: channel._id,
      content: "second",
    });

    const page = await asAlice.query(api.messages.list, {
      channelId: channel._id,
      paginationOpts: FIRST_PAGE,
    });
    expect(page.page.map((m) => m.content)).toEqual(["second", "first"]);
  });

  test("a non-member cannot send or read; only the author can edit/delete", async () => {
    const t = convexTest(schema, modules);
    const alice = await createUser(t, "Alice");
    const bob = await createUser(t, "Bob");
    const asAlice = asUser(t, alice);
    const asBob = asUser(t, bob);

    const serverId = await asAlice.mutation(api.servers.create, {
      name: "Private Server",
    });
    const [channel] = await asAlice.query(api.channels.listForServer, {
      serverId,
    });
    const messageId = await asAlice.mutation(api.messages.send, {
      channelId: channel._id,
      content: "members only",
    });

    // Bob is not a member: send and read are both denied (Principle IV).
    await expect(
      asBob.mutation(api.messages.send, {
        channelId: channel._id,
        content: "intruder",
      }),
    ).rejects.toThrow("Not a member of this server");
    await expect(
      asBob.query(api.messages.list, {
        channelId: channel._id,
        paginationOpts: FIRST_PAGE,
      }),
    ).rejects.toThrow("Not a member of this server");

    // Even after joining, Bob cannot edit or delete Alice's message.
    const invite = await asAlice.query(api.servers.getInviteCode, {
      serverId,
    });
    await asBob.mutation(api.serverMembers.joinByInvite, {
      inviteCode: invite.inviteCode,
    });
    await expect(
      asBob.mutation(api.messages.edit, {
        messageId,
        content: "hijacked",
      }),
    ).rejects.toThrow("Only the author can edit a message");
    await expect(
      asBob.mutation(api.messages.deleteMessage, { messageId }),
    ).rejects.toThrow("Only the author can delete a message");
  });
});
