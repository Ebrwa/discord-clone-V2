/**
 * Unit tests for the framework-agnostic WebRTC logic (constitution
 * Principle VI / research.md §9): the pure reconciliation diff, the
 * per-pair polite/impolite role, and the PeerSession perfect-negotiation
 * state machine — all against a mocked RTCPeerConnection (no real media
 * devices, which headless CI cannot provide).
 *
 * @vitest-environment jsdom
 */
import { describe, expect, test, vi } from "vitest";
import {
  PeerSession,
  diffParticipants,
  isPolite,
  type OutgoingSignal,
} from "../../../src/lib/webrtc/peerConnection";

describe("diffParticipants (reconciliation, research.md §10)", () => {
  test("creates sessions for new arrivals, closes for departures, excludes self", () => {
    const result = diffParticipants({
      connectedUserIds: ["self", "alice", "bob"],
      heldUserIds: ["alice", "carol"],
      selfUserId: "self",
    });
    expect(result.toCreate.sort()).toEqual(["bob"]);
    expect(result.toClose.sort()).toEqual(["carol"]);
  });

  test("no-ops when the connected set matches held sessions (self aside)", () => {
    const result = diffParticipants({
      connectedUserIds: ["self", "alice", "bob"],
      heldUserIds: ["alice", "bob"],
      selfUserId: "self",
    });
    expect(result.toCreate).toEqual([]);
    expect(result.toClose).toEqual([]);
  });

  test("never creates a session to self even if self appears connected", () => {
    const result = diffParticipants({
      connectedUserIds: ["self"],
      heldUserIds: [],
      selfUserId: "self",
    });
    expect(result.toCreate).toEqual([]);
  });
});

describe("isPolite (per-pair role, research.md §5)", () => {
  test("is deterministic and opposite on the two ends of a pair", () => {
    expect(isPolite("aaa", "bbb")).toBe(true);
    expect(isPolite("bbb", "aaa")).toBe(false);
  });
});

// Minimal RTCPeerConnection stand-in: records calls and lets tests drive
// signalingState / iceConnectionState and fire handlers by hand.
class MockPeerConnection {
  localDescription: RTCSessionDescriptionInit | null = null;
  signalingState: RTCSignalingState = "stable";
  iceConnectionState: RTCIceConnectionState = "new";
  connectionState: RTCPeerConnectionState = "new";
  onnegotiationneeded: (() => void) | null = null;
  onicecandidate: ((e: { candidate: RTCIceCandidate | null }) => void) | null =
    null;
  ontrack: ((e: { streams: MediaStream[] }) => void) | null = null;
  oniceconnectionstatechange: (() => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;

  addTrack = vi.fn();
  restartIce = vi.fn();
  close = vi.fn();

  setLocalDescription = vi.fn(async () => {
    // Argument-less setLocalDescription: derive the type from state the
    // way the browser does (offer from stable, answer after a remote offer).
    const type: RTCSdpType =
      this.signalingState === "have-remote-offer" ? "answer" : "offer";
    this.localDescription = { type, sdp: `sdp-${type}` };
    this.signalingState = type === "offer" ? "have-local-offer" : "stable";
  });

  setRemoteDescription = vi.fn(async (desc: RTCSessionDescriptionInit) => {
    this.signalingState = desc.type === "offer" ? "have-remote-offer" : "stable";
  });

  addIceCandidate = vi.fn(async () => {});
}

function makeSession(polite: boolean) {
  const pc = new MockPeerConnection();
  const sent: OutgoingSignal[] = [];
  const session = new PeerSession({
    polite,
    localStream: { getTracks: () => [] } as unknown as MediaStream,
    callbacks: { sendSignal: (s) => sent.push(s), onRemoteStream: () => {} },
    createPeerConnection: () => pc as unknown as RTCPeerConnection,
  });
  return { pc, sent, session };
}

describe("PeerSession perfect negotiation (research.md §7)", () => {
  test("negotiationneeded sends an offer built by setLocalDescription()", async () => {
    const { pc, sent } = makeSession(true);
    await pc.onnegotiationneeded?.();
    expect(pc.setLocalDescription).toHaveBeenCalledOnce();
    expect(sent).toEqual([
      { kind: "offer", payload: JSON.stringify({ type: "offer", sdp: "sdp-offer" }) },
    ]);
  });

  test("answers an incoming offer when there is no collision", async () => {
    const { pc, sent, session } = makeSession(true);
    await session.handleSignal({
      kind: "offer",
      payload: JSON.stringify({ type: "offer", sdp: "remote" }),
    });
    expect(pc.setRemoteDescription).toHaveBeenCalledOnce();
    expect(sent).toEqual([
      { kind: "answer", payload: JSON.stringify({ type: "answer", sdp: "sdp-answer" }) },
    ]);
  });

  test("impolite peer ignores a colliding offer (no answer sent)", async () => {
    const { pc, sent, session } = makeSession(false);
    // Simulate a glare: we are mid-offer when the remote offer arrives.
    pc.signalingState = "have-local-offer";
    await session.handleSignal({
      kind: "offer",
      payload: JSON.stringify({ type: "offer", sdp: "remote" }),
    });
    expect(pc.setRemoteDescription).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  test("polite peer yields to a colliding offer (accepts and answers)", async () => {
    const { pc, sent, session } = makeSession(true);
    pc.signalingState = "have-local-offer";
    await session.handleSignal({
      kind: "offer",
      payload: JSON.stringify({ type: "offer", sdp: "remote" }),
    });
    expect(pc.setRemoteDescription).toHaveBeenCalledOnce();
    expect(sent.some((s) => s.kind === "answer")).toBe(true);
  });

  test("restarts ICE on a failed connection, not on disconnected", () => {
    const { pc } = makeSession(true);
    pc.iceConnectionState = "disconnected";
    pc.oniceconnectionstatechange?.();
    expect(pc.restartIce).not.toHaveBeenCalled();
    pc.iceConnectionState = "failed";
    pc.oniceconnectionstatechange?.();
    expect(pc.restartIce).toHaveBeenCalledOnce();
  });
});
