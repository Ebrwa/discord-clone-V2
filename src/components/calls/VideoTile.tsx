import { useEffect, useRef } from "react";

/**
 * One participant tile (FR-026): live video when their camera is on,
 * avatar fallback when off, with muted and speaking indicators.
 */
export function VideoTile({
  name,
  image,
  stream,
  micOn,
  cameraOn,
  speaking,
  isSelf,
}: {
  name: string | undefined;
  image: string | undefined;
  stream: MediaStream | null;
  micOn: boolean;
  cameraOn: boolean;
  speaking: boolean;
  isSelf: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current !== null) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const showVideo = cameraOn && stream !== null;

  return (
    <div
      className={`relative flex h-full w-full min-h-0 items-center justify-center overflow-hidden rounded-lg bg-rail ${
        speaking ? "ring-2 ring-green-500" : ""
      }`}
    >
      {showVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          // Own audio is already audible locally — never play it back.
          muted={isSelf}
          className="h-full w-full object-cover"
        />
      ) : (
        <>
          {/* Keep the (audio-carrying) stream attached even without video. */}
          <video ref={videoRef} autoPlay playsInline muted={isSelf} hidden />
          {image ? (
            <img
              src={image}
              alt=""
              className="h-20 w-20 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-accent text-3xl font-semibold text-white">
              {(name ?? "?").charAt(0).toUpperCase()}
            </span>
          )}
        </>
      )}
      <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded bg-black/60 px-2 py-0.5 text-xs text-white">
        {name ?? "Unknown user"}
        {isSelf && " (you)"}
        {!micOn && <span title="Muted">🔇</span>}
      </span>
    </div>
  );
}
