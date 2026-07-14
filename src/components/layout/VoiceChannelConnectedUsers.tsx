import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

/**
 * Who's currently connected to a voice channel, shown in the channel
 * list (FR-028) — visible to all server members, not just call
 * participants, via calls.getActiveForScope + callParticipants.listForCall.
 */
export function VoiceChannelConnectedUsers({
  channelId,
}: {
  channelId: Id<"channels">;
}) {
  const activeCall = useQuery(api.calls.getActiveForScope, {
    scopeType: "channel",
    scopeId: channelId,
  });
  const participants = useQuery(
    api.callParticipants.listForCall,
    activeCall != null ? { callId: activeCall.callId } : "skip",
  );
  const connected = (participants ?? []).filter((p) => p.connected);

  if (connected.length === 0) {
    return null;
  }

  return (
    <ul className="ml-7 space-y-0.5 pb-1">
      {connected.map((participant) => (
        <li
          key={participant.userId}
          className="flex items-center gap-1.5 text-xs text-text-muted"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
          {participant.name ?? "Unknown user"}
          {!participant.micOn && <span title="Muted">🔇</span>}
        </li>
      ))}
    </ul>
  );
}
