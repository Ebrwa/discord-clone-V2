import { useParams } from "react-router-dom";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useCall } from "../hooks/useCall";
import { CallView } from "../components/calls/CallView";

/**
 * Voice-channel pane (T034): join screen → live call (FR-023). Joining
 * starts a call or enters the existing one for this channel.
 */
export default function VoiceChannelView() {
  const { serverId, channelId } = useParams<{
    serverId: Id<"servers">;
    channelId: Id<"channels">;
  }>();
  if (channelId === undefined || serverId === undefined) {
    return null;
  }
  return <VoiceChannelInner serverId={serverId} channelId={channelId} />;
}

function VoiceChannelInner({
  serverId,
  channelId,
}: {
  serverId: Id<"servers">;
  channelId: Id<"channels">;
}) {
  const channels = useQuery(api.channels.listForServer, { serverId });
  const channel = channels?.find((c) => c._id === channelId);
  const call = useCall({ scopeType: "channel", scopeId: channelId });

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-rail px-4 py-3 font-semibold text-white">
        🔊 {channel?.name ?? "…"}
      </header>
      {call.active !== null ? (
        <CallView call={call} />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          {call.error !== null && (
            <p className="rounded bg-danger/20 px-3 py-2 text-sm text-red-300">
              {call.error}
            </p>
          )}
          <p className="text-text-muted">
            Join the call to see and hear everyone connected to this channel.
          </p>
          <button
            type="button"
            onClick={() => void call.join()}
            disabled={call.joining}
            className="rounded-full bg-success px-8 py-3 font-medium text-white hover:bg-success-hover disabled:opacity-50"
          >
            {call.joining ? "Joining…" : "Join voice"}
          </button>
        </div>
      )}
    </div>
  );
}
