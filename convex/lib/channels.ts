import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { endActiveCallForScope } from "./calls";

/**
 * Deletes a channel and everything scoped to it: its messages (FR-014),
 * its typing indicators, and — for a voice channel — its active call
 * (FR-032). Shared by channels.deleteChannel and the servers.deleteServer
 * cascade so the two can't diverge.
 */
export async function deleteChannelAndContents(
  ctx: MutationCtx,
  channel: Doc<"channels">,
  now: number,
): Promise<void> {
  const messages = await ctx.db
    .query("messages")
    .withIndex("by_channel_and_time", (q) => q.eq("channelId", channel._id))
    .collect();
  for (const message of messages) {
    await ctx.db.delete(message._id);
  }

  const typingRows = await ctx.db
    .query("typingIndicators")
    .withIndex("by_scope", (q) =>
      q.eq("scopeType", "channel").eq("scopeId", channel._id),
    )
    .collect();
  for (const row of typingRows) {
    await ctx.db.delete(row._id);
  }

  if (channel.type === "voice") {
    await endActiveCallForScope(ctx, "channel", channel._id, now);
  }

  await ctx.db.delete(channel._id);
}
