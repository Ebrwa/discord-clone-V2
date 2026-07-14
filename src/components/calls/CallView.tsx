import type { useCall } from "../../hooks/useCall";
import { CallControls } from "./CallControls";
import { VideoTile } from "./VideoTile";

/**
 * Active-call layout: a tile per connected participant (self first),
 * remote media wired from useCall's remoteStreams, controls below.
 */
export function CallView({ call }: { call: ReturnType<typeof useCall> }) {
  const connected = call.participants.filter((p) => p.connected);
  const self = connected.find((p) => p.userId === call.currentUserId);
  const others = connected.filter((p) => p.userId !== call.currentUserId);

  // Constrain BOTH axes (cols and rows) so tiles always fit the available
  // height. Without row constraints, a single full-width tile is taller
  // than the pane and pushes the controls bar out of view. Caps at 4
  // participants (FR-024): 1→1x1, 2→2x1, 3-4→2x2.
  const count = connected.length;
  const gridClass =
    count <= 1
      ? "grid-cols-1 grid-rows-1"
      : count === 2
        ? "grid-cols-2 grid-rows-1"
        : "grid-cols-2 grid-rows-2";

  return (
    <div className="flex h-full flex-col">
      {call.notice !== null && (
        <p className="bg-rail/60 px-4 py-2 text-center text-sm text-text-muted">
          {call.notice}
        </p>
      )}
      <div className={`grid min-h-0 flex-1 gap-3 overflow-hidden p-4 ${gridClass}`}>
        {self !== undefined && (
          <VideoTile
            name={self.name}
            image={self.image}
            stream={call.localStream}
            micOn={call.micOn}
            cameraOn={call.cameraOn}
            speaking={self.speaking}
            isSelf
          />
        )}
        {others.map((participant) => (
          <VideoTile
            key={participant.userId}
            name={participant.name}
            image={participant.image}
            stream={call.remoteStreams.get(participant.userId) ?? null}
            micOn={participant.micOn}
            cameraOn={participant.cameraOn}
            speaking={participant.speaking}
            isSelf={false}
          />
        ))}
      </div>
      <CallControls
        micOn={call.micOn}
        cameraOn={call.cameraOn}
        hasCamera={call.hasCamera}
        onToggleMic={call.toggleMic}
        onToggleCamera={call.toggleCamera}
        onLeave={() => void call.leave()}
      />
    </div>
  );
}
