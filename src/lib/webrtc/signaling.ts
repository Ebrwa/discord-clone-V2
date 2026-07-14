// Translates Convex `signals` rows into PeerSession calls (research.md
// §5): the useCall hook subscribes to signals.listForCurrentUser and
// feeds new rows through here; each row is consumed (deleted server-side)
// after its payload has been applied so the table stays small.

import type { PeerSession, SignalKind } from "./peerConnection";

export type IncomingSignalRow = {
  _id: string;
  fromUserId: string;
  kind: SignalKind;
  payload: string;
};

/**
 * Apply a batch of incoming signal rows in arrival order. Rows from a
 * sender we hold no session for (e.g. a peer that departed between the
 * write and our read) are consumed without applying — they'd otherwise
 * sit in the table forever.
 */
export async function applySignalRows(
  rows: IncomingSignalRow[],
  getSession: (fromUserId: string) => PeerSession | undefined,
  consume: (signalId: string) => Promise<void>,
): Promise<void> {
  for (const row of rows) {
    const session = getSession(row.fromUserId);
    if (session !== undefined) {
      try {
        await session.handleSignal({ kind: row.kind, payload: row.payload });
      } catch (error) {
        // A malformed or out-of-order signal must not wedge the whole
        // batch — log and move on; perfect negotiation recovers.
        console.error("Failed to apply WebRTC signal", error);
      }
    }
    await consume(row._id);
  }
}
