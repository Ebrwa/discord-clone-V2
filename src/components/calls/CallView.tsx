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

  return (
    <div className="flex h-full flex-col">
      <div
        className={`grid min-h-0 flex-1 gap-3 p-4 ${
          connected.length <= 1
            ? "grid-cols-1"
            : connected.length <= 4
              ? "grid-cols-2"
              : "grid-cols-3"
        }`}
      >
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
        onToggleMic={call.toggleMic}
        onToggleCamera={call.toggleCamera}
        onLeave={() => void call.leave()}
      />
    </div>
  );
}
