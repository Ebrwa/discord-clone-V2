/** Mic/camera toggles and leave (FR-025, FR-027). */
export function CallControls({
  micOn,
  cameraOn,
  onToggleMic,
  onToggleCamera,
  onLeave,
}: {
  micOn: boolean;
  cameraOn: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onLeave: () => void;
}) {
  return (
    <div className="flex items-center justify-center gap-3 py-4">
      <button
        type="button"
        onClick={onToggleMic}
        title={micOn ? "Mute microphone" : "Unmute microphone"}
        className={`rounded-full px-4 py-3 text-lg ${
          micOn
            ? "bg-chat-hover text-white hover:bg-rail"
            : "bg-danger text-white"
        }`}
      >
        {micOn ? "🎙️" : "🔇"}
      </button>
      <button
        type="button"
        onClick={onToggleCamera}
        title={cameraOn ? "Turn camera off" : "Turn camera on"}
        className={`rounded-full px-4 py-3 text-lg ${
          cameraOn
            ? "bg-chat-hover text-white hover:bg-rail"
            : "bg-danger text-white"
        }`}
      >
        {cameraOn ? "📷" : "🚫"}
      </button>
      <button
        type="button"
        onClick={onLeave}
        title="Leave call"
        className="rounded-full bg-danger px-6 py-3 text-lg text-white hover:opacity-90"
      >
        📞
      </button>
    </div>
  );
}
