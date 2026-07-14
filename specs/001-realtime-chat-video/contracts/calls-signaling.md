# Contract: Voice/Video Calls & WebRTC Signaling

Convex functions in `convex/calls.ts`, `convex/callParticipants.ts`,
`convex/signals.ts`. A call is scoped identically to a DM thread or a
voice channel (`scopeType`/`scopeId`, see [data-model.md](./data-model.md)).
Authorization: `requireServerMember` for `scopeType: "channel"` (and the
channel must be `type: "voice"`); `requireThreadParticipant` for
`scopeType: "thread"`.

## `calls.join` (mutation)

- **Args**: `{ scopeType: "channel" | "thread", scopeId: Id<"channels"> | Id<"directMessageThreads"> }`
- **Returns**: `{ callId: Id<"calls">, participantId: Id<"callParticipants"> }`
- **Auth**: scope-appropriate check above.
- **"Connected" definition used throughout this function** (matches
  `callParticipants.listForCall`'s `connected` field, not raw
  `leftAt: null`): a `callParticipants` row counts as connected iff
  `leftAt === null && now - lastSeenAt <= 10_000`. Using the same
  10-second-grace-period definition here as on the read side prevents a
  participant who silently disconnected (crashed tab, closed laptop —
  never called `.leave()`) from permanently occupying a slot or keeping
  a call "full"/"active" forever.
- **Behavior**:
  1. Looks up the call for the scope via `by_scope_active`
     (`endedAt: null`). If one exists but has zero **connected**
     participants (everyone either explicitly left or went stale beyond
     the grace period, and nothing else ever revisits `endedAt`), treat
     it as dead: set its `endedAt = now` right here (lazy cleanup, no
     scheduled job) and proceed as if no active call existed.
  2. If, after step 1, an active call exists and the caller already has
     a **connected** row on it, this join is a no-op: return that
     existing `{ callId, participantId }` unchanged — no new row, no
     reset of `micOn`/`cameraOn`/`speaking`, no disruption to an
     already-working peer connection. This makes `calls.join` idempotent
     against a page refresh, a double-click, or any other duplicate call
     while already connected.
  3. Otherwise, if the active call already has 4 **connected**
     participants, reject with `"Call is full"` (FR-024).
  4. If none of the above apply: create a new `calls` row if none active
     existed; mark `leftAt = now` on any other **connected**
     `callParticipants` row for the caller on a *different* call (spec
     Assumption: joining a call leaves any previous one); create the
     caller's `callParticipants` row (`micOn`/`cameraOn` default `true`,
     `speaking: false`, `lastSeenAt: now`).
- **Satisfies**: FR-023, FR-024, FR-029, FR-034.

## `callParticipants.leave` (mutation)

- **Args**: `{ participantId: Id<"callParticipants"> }`
- **Auth**: caller must own the `callParticipants` row.
- **Behavior**: Sets `leftAt = now`; if no other **connected** row
  remains for this `callId` (same definition as `calls.join` above — a
  stale, never-explicitly-left row does not count as remaining), sets
  `calls.endedAt = now`.
- **Satisfies**: FR-027.

## `callParticipants.heartbeat` (mutation)

- **Args**: `{ participantId: Id<"callParticipants"> }`
- **Auth**: caller must own the row.
- **Behavior**: Updates `lastSeenAt = now`, called every few seconds
  while connected. A reader treats the participant as departed once
  `now - lastSeenAt > 10_000` with no `leave` call recorded — the
  10-second reconnect grace period (FR-034, SC-010).
- **Satisfies**: FR-034.

## `callParticipants.setMediaState` (mutation)

- **Args**: `{ participantId: Id<"callParticipants">, micOn?: boolean, cameraOn?: boolean, speaking?: boolean }`
- **Auth**: caller must own the row.
- **Satisfies**: FR-025, FR-026.

## `callParticipants.listForCall` (query)

- **Args**: `{ callId: Id<"calls"> }`
- **Returns**: `Array<{ userId, name, image, micOn, cameraOn, speaking, connected: boolean }>`
  — `connected` computed as `leftAt === null && now - lastSeenAt <= 10_000`.
- **Auth**: scope-appropriate check (participant must belong to the same
  scope as the call).
- **Satisfies**: FR-026, FR-028.

## `calls.getActiveForScope` (query)

- **Args**: `{ scopeType, scopeId }`
- **Returns**: `{ callId } | null` and, combined with
  `callParticipants.listForCall`, backs the channel list's "who's
  connected" display (FR-028).
- **Auth**: scope-appropriate check.

## `signals.send` (mutation)

- **Args**: `{ callId: Id<"calls">, toUserId: Id<"users">, kind: "offer" | "answer" | "ice-candidate", payload: string }`
- **Auth**: caller must have an active `callParticipants` row for
  `callId`; `toUserId` must also have an active row for the same call.
- **Satisfies**: research.md §5 (signaling relay).

## `signals.listForCurrentUser` (query)

- **Args**: `{ callId: Id<"calls"> }`
- **Returns**: `Array<{ _id, fromUserId, kind, payload }>` — rows where
  `toUserId === caller`, via `by_recipient`.
- **Auth**: caller must have an active `callParticipants` row for
  `callId`.

## `signals.consume` (mutation)

- **Args**: `{ signalId: Id<"signals"> }`
- **Auth**: caller must be the signal's `toUserId`.
- **Behavior**: Deletes the row after the client has applied its
  payload to the local `RTCPeerConnection` (research.md §5 cleanup).

## Client-side WebRTC responsibility (not a Convex contract)

`src/lib/webrtc/peerConnection.ts` owns creating `RTCPeerConnection`
instances (one per remote participant, full mesh), attaching local
media tracks, configuring
`iceServers: [{ urls: "stun:stun.l.google.com:19302" }]`, and wiring
`onicecandidate`/`ontrack` to `signals.send` / the remote video tile.
`src/lib/webrtc/signaling.ts` translates between this module and the
`signals.*` functions above. No TURN server is configured (research.md
§6) — connections between peers on restrictive NATs may fail; this is a
documented v1 limitation, not a defect.

**Exactly when to create/close each of these `RTCPeerConnection`
instances** — the reconciliation algorithm that diffs the reactive
`callParticipants.listForCall` result against currently-held peer
connections — is fully specified in
[research.md §10](../research.md#10-peer-connection-reconciliation-client-side-added-2026-07-14),
not just this one-paragraph summary.
