// Framework-agnostic WebRTC session management (constitution Principle VI:
// no React in here, unit-testable with a mocked RTCPeerConnection).
// Implements MDN's perfect-negotiation pattern and restartIce() recovery
// exactly as specified in research.md §7.

export type SignalKind = "offer" | "answer" | "ice-candidate";

export type OutgoingSignal = { kind: SignalKind; payload: string };

export type PeerSessionCallbacks = {
  sendSignal: (signal: OutgoingSignal) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
};

// STUN-only per plan (research.md §6): no TURN server in v1, so peers on
// symmetric/restrictive NATs may fail to connect — documented limitation.
export const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
];

/**
 * Polite/impolite role for perfect negotiation, assigned PER PAIR (not
 * globally per client — research.md §5): deterministic on both ends by
 * comparing user IDs, lower ID is polite.
 */
export function isPolite(localUserId: string, remoteUserId: string): boolean {
  return localUserId < remoteUserId;
}

/**
 * Pure reconciliation diff (research.md §10): which peers need an
 * RTCPeerConnection created or closed, given who is currently connected
 * (from the reactive callParticipants.listForCall result) versus which
 * sessions we hold. Excludes self; no-ops for unchanged peers.
 */
export function diffParticipants(opts: {
  connectedUserIds: string[];
  heldUserIds: string[];
  selfUserId: string;
}): { toCreate: string[]; toClose: string[] } {
  const connected = new Set(
    opts.connectedUserIds.filter((id) => id !== opts.selfUserId),
  );
  const held = new Set(opts.heldUserIds);
  return {
    toCreate: [...connected].filter((id) => !held.has(id)),
    toClose: [...held].filter((id) => !connected.has(id)),
  };
}

/**
 * One pairwise peer connection in the full mesh, wrapped with the perfect
 * negotiation state machine. `createPeerConnection` is injectable so unit
 * tests can substitute a mock (research.md §9).
 */
export class PeerSession {
  private readonly pc: RTCPeerConnection;
  private readonly callbacks: PeerSessionCallbacks;
  readonly polite: boolean;

  // The three perfect-negotiation flags (research.md §7). Checking only
  // signalingState === "stable" without these reintroduces the glare race
  // the pattern exists to fix.
  private makingOffer = false;
  private ignoreOffer = false;
  private isSettingRemoteAnswerPending = false;

  constructor(opts: {
    polite: boolean;
    localStream: MediaStream;
    callbacks: PeerSessionCallbacks;
    createPeerConnection?: (config: RTCConfiguration) => RTCPeerConnection;
  }) {
    const create =
      opts.createPeerConnection ??
      ((config: RTCConfiguration) => new RTCPeerConnection(config));
    this.pc = create({ iceServers: ICE_SERVERS });
    this.polite = opts.polite;
    this.callbacks = opts.callbacks;

    for (const track of opts.localStream.getTracks()) {
      this.pc.addTrack(track, opts.localStream);
    }

    this.pc.onnegotiationneeded = async () => {
      try {
        this.makingOffer = true;
        // Argument-less setLocalDescription auto-creates the right
        // description type (research.md §7).
        await this.pc.setLocalDescription();
        const description = this.pc.localDescription;
        if (description !== null) {
          this.callbacks.sendSignal({
            kind: description.type === "offer" ? "offer" : "answer",
            payload: JSON.stringify(description),
          });
        }
      } finally {
        this.makingOffer = false;
      }
    };

    this.pc.onicecandidate = (event) => {
      if (event.candidate !== null) {
        this.callbacks.sendSignal({
          kind: "ice-candidate",
          payload: JSON.stringify(event.candidate),
        });
      }
    };

    this.pc.ontrack = (event) => {
      const stream = event.streams[0];
      if (stream !== undefined) {
        this.callbacks.onRemoteStream(stream);
      }
    };

    this.pc.oniceconnectionstatechange = () => {
      // Restart on "failed" only — "disconnected" can self-recover and
      // restarting there is premature (research.md §7).
      if (this.pc.iceConnectionState === "failed") {
        this.pc.restartIce();
      }
    };

    this.pc.onconnectionstatechange = () => {
      this.callbacks.onConnectionStateChange?.(this.pc.connectionState);
    };
  }

  /** Apply one incoming signal (offer/answer/ICE candidate) from the remote peer. */
  async handleSignal(signal: { kind: SignalKind; payload: string }) {
    if (signal.kind === "ice-candidate") {
      const candidate = JSON.parse(signal.payload) as RTCIceCandidateInit;
      try {
        await this.pc.addIceCandidate(candidate);
      } catch (error) {
        // Candidates trailing an offer we deliberately ignored are
        // expected to fail — anything else is a real error (MDN pattern).
        if (!this.ignoreOffer) {
          throw error;
        }
      }
      return;
    }

    const description = JSON.parse(
      signal.payload,
    ) as RTCSessionDescriptionInit;
    const readyForOffer =
      !this.makingOffer &&
      (this.pc.signalingState === "stable" ||
        this.isSettingRemoteAnswerPending);
    const offerCollision = description.type === "offer" && !readyForOffer;
    this.ignoreOffer = !this.polite && offerCollision;
    if (this.ignoreOffer) {
      return;
    }

    this.isSettingRemoteAnswerPending = description.type === "answer";
    await this.pc.setRemoteDescription(description);
    this.isSettingRemoteAnswerPending = false;

    if (description.type === "offer") {
      await this.pc.setLocalDescription();
      const answer = this.pc.localDescription;
      if (answer !== null) {
        this.callbacks.sendSignal({
          kind: "answer",
          payload: JSON.stringify(answer),
        });
      }
    }
  }

  close() {
    this.pc.close();
  }
}
