import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  PeerSession,
  diffParticipants,
  isPolite,
} from "../lib/webrtc/peerConnection";
import { applySignalRows } from "../lib/webrtc/signaling";

export type CallScope =
  | { scopeType: "channel"; scopeId: Id<"channels"> }
  | { scopeType: "thread"; scopeId: Id<"directMessageThreads"> };

type ActiveCall = {
  callId: Id<"calls">;
  participantId: Id<"callParticipants">;
};

// tasks.md T033: mirror usePresenceHeartbeat's pattern at a faster cadence
// (every 4s within the server's 10s connected window) — without this,
// lastSeenAt never advances and every participant would appear to
// disconnect ~10s after joining (FR-034/SC-010).
const CALL_HEARTBEAT_MS = 4_000;

// Local audio-level detection for the speaking indicator (FR-026).
const SPEAKING_CHECK_MS = 400;
const SPEAKING_THRESHOLD = 25;

/**
 * Owns the client side of a call: join/leave, the local media stream,
 * mic/camera toggles, the call heartbeat, incoming-signal application,
 * and the peer-connection reconciliation loop (research.md §10) that
 * diffs the reactive roster against held RTCPeerConnections.
 */
export function useCall(scope: CallScope) {
  const currentUser = useQuery(api.users.getCurrentUser);
  const joinMutation = useMutation(api.calls.join);
  const leaveMutation = useMutation(api.callParticipants.leave);
  const heartbeatMutation = useMutation(api.callParticipants.heartbeat);
  const setMediaState = useMutation(api.callParticipants.setMediaState);
  const sendSignal = useMutation(api.signals.send);
  const consumeSignal = useMutation(api.signals.consume);

  const [active, setActive] = useState<ActiveCall | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<
    ReadonlyMap<string, MediaStream>
  >(new Map());
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sessionsRef = useRef(new Map<string, PeerSession>());
  const localStreamRef = useRef<MediaStream | null>(null);
  const micOnRef = useRef(true);

  const participants =
    useQuery(
      api.callParticipants.listForCall,
      active !== null ? { callId: active.callId } : "skip",
    ) ?? [];
  const signalRows =
    useQuery(
      api.signals.listForCurrentUser,
      active !== null ? { callId: active.callId } : "skip",
    ) ?? [];

  const endCallLocally = useCallback(() => {
    for (const session of sessionsRef.current.values()) {
      session.close();
    }
    sessionsRef.current.clear();
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStreams(new Map());
    setActive(null);
    setMicOn(true);
    setCameraOn(true);
    micOnRef.current = true;
  }, []);

  const join = useCallback(async () => {
    setError(null);
    setJoining(true);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true,
      });
    } catch {
      setError(
        "Could not access your camera or microphone. Check browser permissions.",
      );
      setJoining(false);
      return;
    }
    try {
      const result = await joinMutation(scope);
      localStreamRef.current = stream;
      setLocalStream(stream);
      setActive(result);
    } catch (err) {
      stream.getTracks().forEach((track) => track.stop());
      setError(
        err instanceof Error && err.message.includes("Call is full")
          ? "This call is full (4 participants maximum)."
          : "Could not join the call.",
      );
    } finally {
      setJoining(false);
    }
  }, [joinMutation, scope]);

  const leave = useCallback(async () => {
    const current = active;
    endCallLocally();
    if (current !== null) {
      try {
        await leaveMutation({ participantId: current.participantId });
      } catch {
        // Already removed server-side (kicked, channel deleted) — the
        // local teardown above is all that matters.
      }
    }
  }, [active, endCallLocally, leaveMutation]);

  // Leave the call when the view unmounts (navigating away).
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    return () => {
      void leaveRef.current();
    };
  }, []);

  // Call heartbeat (FR-034): a failure means we were removed server-side
  // (kicked mid-call, channel deleted, grace expired) — tear down locally.
  useEffect(() => {
    if (active === null) {
      return;
    }
    const id = setInterval(() => {
      heartbeatMutation({ participantId: active.participantId }).catch(() => {
        endCallLocally();
      });
    }, CALL_HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [active, heartbeatMutation, endCallLocally]);

  // Peer reconciliation (research.md §10). Keyed on the sorted connected
  // IDs so mic/camera/speaking-only roster changes don't re-run the diff.
  const connectedKey = useMemo(
    () =>
      participants
        .filter((p) => p.connected)
        .map((p) => p.userId as string)
        .sort()
        .join(","),
    [participants],
  );
  useEffect(() => {
    if (active === null || currentUser == null || localStream === null) {
      return;
    }
    const connectedUserIds = connectedKey === "" ? [] : connectedKey.split(",");
    const { toCreate, toClose } = diffParticipants({
      connectedUserIds,
      heldUserIds: [...sessionsRef.current.keys()],
      selfUserId: currentUser._id,
    });
    for (const userId of toCreate) {
      const session = new PeerSession({
        polite: isPolite(currentUser._id, userId),
        localStream,
        callbacks: {
          sendSignal: (signal) => {
            void sendSignal({
              callId: active.callId,
              toUserId: userId as Id<"users">,
              kind: signal.kind,
              payload: signal.payload,
            });
          },
          onRemoteStream: (stream) => {
            setRemoteStreams((prev) => new Map(prev).set(userId, stream));
          },
        },
      });
      sessionsRef.current.set(userId, session);
    }
    for (const userId of toClose) {
      sessionsRef.current.get(userId)?.close();
      sessionsRef.current.delete(userId);
      setRemoteStreams((prev) => {
        const next = new Map(prev);
        next.delete(userId);
        return next;
      });
    }
  }, [connectedKey, active, currentUser, localStream, sendSignal]);

  // Apply incoming signals in arrival order, consuming each row.
  useEffect(() => {
    if (active === null || signalRows.length === 0) {
      return;
    }
    void applySignalRows(
      signalRows,
      (fromUserId) => sessionsRef.current.get(fromUserId),
      async (signalId) => {
        await consumeSignal({ signalId: signalId as Id<"signals"> });
      },
    );
  }, [signalRows, active, consumeSignal]);

  // Speaking detection from the local mic level (FR-026); guarded so
  // non-browser test environments simply skip it.
  useEffect(() => {
    if (
      active === null ||
      localStream === null ||
      typeof AudioContext === "undefined"
    ) {
      return;
    }
    const audioContext = new AudioContext();
    const source = audioContext.createMediaStreamSource(localStream);
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const levels = new Uint8Array(analyser.frequencyBinCount);
    let lastSpeaking = false;
    const id = setInterval(() => {
      analyser.getByteFrequencyData(levels);
      const average = levels.reduce((sum, v) => sum + v, 0) / levels.length;
      const speaking = micOnRef.current && average > SPEAKING_THRESHOLD;
      if (speaking !== lastSpeaking) {
        lastSpeaking = speaking;
        void setMediaState({ participantId: active.participantId, speaking });
      }
    }, SPEAKING_CHECK_MS);
    return () => {
      clearInterval(id);
      void audioContext.close();
    };
  }, [active, localStream, setMediaState]);

  const toggleMic = useCallback(() => {
    if (active === null || localStreamRef.current === null) {
      return;
    }
    const next = !micOn;
    setMicOn(next);
    micOnRef.current = next;
    for (const track of localStreamRef.current.getAudioTracks()) {
      track.enabled = next;
    }
    void setMediaState({ participantId: active.participantId, micOn: next });
  }, [active, micOn, setMediaState]);

  const toggleCamera = useCallback(() => {
    if (active === null || localStreamRef.current === null) {
      return;
    }
    const next = !cameraOn;
    setCameraOn(next);
    for (const track of localStreamRef.current.getVideoTracks()) {
      track.enabled = next;
    }
    void setMediaState({
      participantId: active.participantId,
      cameraOn: next,
    });
  }, [active, cameraOn, setMediaState]);

  return {
    active,
    join,
    leave,
    joining,
    error,
    localStream,
    remoteStreams,
    participants,
    micOn,
    cameraOn,
    toggleMic,
    toggleCamera,
    currentUserId: currentUser?._id,
  };
}
