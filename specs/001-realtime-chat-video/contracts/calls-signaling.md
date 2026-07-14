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
- **Behavior**:
  1. Finds the active call for the scope (`by_scope_active`) or creates
     one if none exists.
  2. Rejects with `"Call is full"` if 4 `callParticipants` rows with
     `leftAt: null` already exist for it (FR-024).
  3. Marks `leftAt = now` on any other active `callParticipants` row for
     the caller (spec Assumption: joining a call leaves any previous
     one).
  4. Creates the caller's `callParticipants` row (`micOn`/`cameraOn`
     default `true`, `speaking: false`, `lastSeenAt: now`).
- **Satisfies**: FR-023, FR-024, FR-029.

## `callParticipants.leave` (mutation)

- **Args**: `{ participantId: Id<"callParticipants"> }`
- **Auth**: caller must own the `callParticipants` row.
- **Behavior**: Sets `leftAt = now`; if this was the last active
  participant, sets `calls.endedAt = now`.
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
