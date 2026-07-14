/**
 * Unit tests for applySignalRows (research.md §5): routes each incoming
 * signal row to the matching PeerSession in arrival order and consumes
 * every row, including ones from a sender we hold no session for.
 *
 * @vitest-environment jsdom
 */
import { describe, expect, test, vi } from "vitest";
import { applySignalRows } from "../../../src/lib/webrtc/signaling";
import type { PeerSession } from "../../../src/lib/webrtc/peerConnection";

function fakeSession() {
  return { handleSignal: vi.fn(async () => {}) } as unknown as PeerSession & {
    handleSignal: ReturnType<typeof vi.fn>;
  };
}

describe("applySignalRows", () => {
  test("applies each row to its sender's session and consumes it", async () => {
    const alice = fakeSession();
    const consumed: string[] = [];
    await applySignalRows(
      [
        { _id: "s1", fromUserId: "alice", kind: "offer", payload: "o" },
        { _id: "s2", fromUserId: "alice", kind: "ice-candidate", payload: "c" },
      ],
      (from) => (from === "alice" ? alice : undefined),
      async (id) => {
        consumed.push(id);
      },
    );
    expect(alice.handleSignal).toHaveBeenCalledTimes(2);
    expect(consumed).toEqual(["s1", "s2"]);
  });

  test("consumes rows from an unknown sender without applying", async () => {
    const consumed: string[] = [];
    await applySignalRows(
      [{ _id: "s1", fromUserId: "ghost", kind: "offer", payload: "o" }],
      () => undefined,
      async (id) => {
        consumed.push(id);
      },
    );
    // No session to apply to, but the row is still cleaned up.
    expect(consumed).toEqual(["s1"]);
  });

  test("a throwing handler does not stop the batch, and rows still consume", async () => {
    const bad = {
      handleSignal: vi.fn(async () => {
        throw new Error("malformed");
      }),
    } as unknown as PeerSession;
    const consumed: string[] = [];
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await applySignalRows(
      [
        { _id: "s1", fromUserId: "bob", kind: "offer", payload: "bad" },
        { _id: "s2", fromUserId: "bob", kind: "answer", payload: "ok" },
      ],
      () => bad,
      async (id) => {
        consumed.push(id);
      },
    );
    expect(consumed).toEqual(["s1", "s2"]);
    errorSpy.mockRestore();
  });
});
