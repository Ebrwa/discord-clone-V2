# Phase 1 Data Model: Real-Time Chat & Video Calling Platform

Convex document tables, derived from [spec.md](./spec.md)'s Key Entities
and Functional Requirements, plus the clarifications recorded in the
spec's `## Clarifications` section. Every table lists the indexes needed
for its access patterns (constitution Principle III / research.md §1).

One deliberate deviation from the plan's "suggested tables" list: there
is no separate `invites` table. A server's invite code is stored directly
as a field on `servers` (see below) — regenerating it just overwrites the
field. This is simpler than a separate table for a feature with no invite
history/audit requirement (spec has no such requirement), consistent with
Simplicity First.

**A note on "(unique, ...)" index labels below**: Convex indexes are not
natively uniqueness-enforcing the way a SQL `UNIQUE` constraint is —
`.index()` only defines a queryable sort order. Every "(unique, ...)"
annotation in this document describes an invariant the *mutation* must
enforce itself, by querying the index first and then deciding to
reuse/reject/no-op instead of blindly inserting — not something the
database guarantees automatically. Contracts that already describe this
check explicitly (e.g. `serverMembers.joinByInvite`'s "no-ops if already
a member", `directMessageThreads.openOrGet`'s "returns the existing
thread... otherwise creates it", `presence.heartbeat`'s "upserts") are
compliant; `calls.join`/`callParticipants` (see below) previously lacked
this check and has been corrected to include it (see
[contracts/calls-signaling.md](./contracts/calls-signaling.md)).

## users

Provided by Convex Auth's `authTables` (from `@convex-dev/auth/server`),
spread into `defineSchema` and **redefined inline** to add this
feature's profile fields — there is no separate app-level `users` table
joined by an `authId` field (research.md §2). This table's `_id`
(`Id<"users">`) is the same ID used everywhere else in this data model
(`serverMembers.userId`, `messages.authorId`, etc.), resolved for the
current caller via `getAuthUserId(ctx)`, not a secondary lookup.

```ts
import { authTables } from "@convex-dev/auth/server";

const schema = defineSchema({
  ...authTables,
  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
  }).index("email", ["email"]),
  // ...this feature's other tables below
});
```

| Field | Type | Notes |
|---|---|---|
| `_id` | `Id<"users">` | |
| `name` | `string \| undefined` | Display name (FR-002); enforced non-empty, ≤ 50 chars in `users.updateProfile` |
| `image` | `string \| undefined` | Avatar (FR-002); undefined renders a default avatar. Named `image` (not `avatarUrl`) to match Convex Auth's own field |
| `email` | `string \| undefined` | Populated by the Password provider at sign-up |
| `emailVerificationTime` | `number \| undefined` | Managed by Convex Auth; unused by this feature |

**Indexes**: `email` (`email`) — required by Convex Auth's own schema
convention. No custom index is needed for this feature's own lookups,
since the authenticated caller's `Id<"users">` is resolved directly by
`getAuthUserId(ctx)`.

**Note**: `authTables` also defines Convex Auth's own internal tables
(`authAccounts`, `authSessions`, etc.); they are not modeled here since
this feature's functions never read or write them directly.

## presence

Backs FR-003/FR-008/SC-006. One row per user; "online" is computed at
read time as `now - lastActiveAt < 30_000` (30s staleness threshold, per
research.md §4) — no `status` field to keep in sync.

| Field | Type | Notes |
|---|---|---|
| `_id` | `Id<"presence">` | |
| `userId` | `Id<"users">` | |
| `lastActiveAt` | `number` | Updated by a client heartbeat mutation (~10s interval) |

**Indexes**: `by_user` (unique, `userId`).

## servers

FR-004/FR-009/FR-031. `ownerId` is fixed at creation; there is no
ownership-transfer mechanism in v1 (Clarifications: owner can only exit
by deleting the server).

| Field | Type | Notes |
|---|---|---|
| `_id` | `Id<"servers">` | |
| `name` | `string` | Non-empty, max 100 chars (FR-009 renameable) |
| `imageUrl` | `string \| null` | Optional (FR-004) |
| `ownerId` | `Id<"users">` | Immutable after creation |
| `inviteCode` | `string` | Opaque random token; regenerating overwrites this value (FR-007) |
| `createdAt` | `number` | |

**Indexes**: `by_owner` (`ownerId`) — list servers a user owns;
`by_invite_code` (unique, `inviteCode`) — resolve an invite link.

## serverMembers

FR-004/FR-008/FR-010/FR-011/FR-030. Membership row exists for the owner
too, so member listings (FR-008) don't need to special-case them; "is
owner" is derived by comparing `userId` to `servers.ownerId`, not stored
redundantly.

| Field | Type | Notes |
|---|---|---|
| `_id` | `Id<"serverMembers">` | |
| `serverId` | `Id<"servers">` | |
| `userId` | `Id<"users">` | |
| `joinedAt` | `number` | |

**Indexes**: `by_server` (`serverId`) — member list/sidebar;
`by_server_and_user` (unique, `serverId`, `userId`) — membership check
used by every authorization helper (research.md §1); `by_user`
(`userId`) — "servers I belong to" for DM shared-server checks (FR-021).

**Validation/business rules**: A row for `(serverId, servers.ownerId)`
is created transactionally with the server (Acceptance Scenario: server
creation). Deleting the owner's own row is rejected at the mutation
level (FR-011) — only `servers` deletion removes it.

## channels

FR-005/FR-012/FR-013/FR-014/FR-032.

| Field | Type | Notes |
|---|---|---|
| `_id` | `Id<"channels">` | |
| `serverId` | `Id<"servers">` | |
| `name` | `string` | Non-empty, max 100 chars |
| `type` | `"text" \| "voice"` | |
| `createdAt` | `number` | |

**Indexes**: `by_server` (`serverId`) — channel list, and to find the
default "general" channel created with a new server.

**Lifecycle**: Deleting a channel cascades to delete its `messages`
(FR-014) and, if `type: "voice"`, immediately ends its active `calls`
row and disconnects all `callParticipants` (FR-032).

## messages

FR-015 through FR-019. Edits keep the row (with `editedAt` set);
deletes hard-delete the row — the spec requires deletion to remove the
message for everyone, with no undo/audit requirement that would justify
a soft-delete flag (Simplicity First).

| Field | Type | Notes |
|---|---|---|
| `_id` | `Id<"messages">` | |
| `channelId` | `Id<"channels">` | |
| `authorId` | `Id<"users">` | |
| `content` | `string` | Non-empty after trimming |
| `createdAt` | `number` | |
| `editedAt` | `number \| null` | Set on edit (FR-017 "edited" marker); null if never edited |

**Indexes**: `by_channel_and_time` (`channelId`, `createdAt`) — newest-
first paginated history with infinite scroll (FR-019).

**State transitions**: `created` → (`edited` →)* `deleted` (row removed).
Only `authorId` may edit/delete (FR-017/FR-018).

## directMessageThreads

FR-021/FR-033. Canonical pair ordering (`userAId` < `userBId` by ID
string comparison) enforces a single thread per pair via a unique index.

| Field | Type | Notes |
|---|---|---|
| `_id` | `Id<"directMessageThreads">` | |
| `userAId` | `Id<"users">` | Lower of the two IDs |
| `userBId` | `Id<"users">` | Higher of the two IDs |
| `createdAt` | `number` | |

**Indexes**: `by_pair` (unique, `userAId`, `userBId`); `by_user_a` and
`by_user_b` — "my DM threads" listing (union of both).

**Validation/business rules**: Opening a thread requires a shared server
at creation time only (FR-021); once created, the thread is never
revoked even if the pair later shares no server (FR-033, Clarifications).

## directMessages

Mirrors `messages` (FR-022).

| Field | Type | Notes |
|---|---|---|
| `_id` | `Id<"directMessages">` | |
| `threadId` | `Id<"directMessageThreads">` | |
| `authorId` | `Id<"users">` | |
| `content` | `string` | Non-empty after trimming |
| `createdAt` | `number` | |
| `editedAt` | `number \| null` | |

**Indexes**: `by_thread_and_time` (`threadId`, `createdAt`).

## typingIndicators

FR-020. A single table covers both channels and DM threads via a
polymorphic `scope`.

| Field | Type | Notes |
|---|---|---|
| `_id` | `Id<"typingIndicators">` | |
| `scopeType` | `"channel" \| "thread"` | |
| `scopeId` | `Id<"channels"> \| Id<"directMessageThreads">` | |
| `userId` | `Id<"users">` | |
| `lastTypingAt` | `number` | Updated on each keystroke, debounced client-side |

**Indexes**: `by_scope` (`scopeType`, `scopeId`) — "who's typing here,"
filtered at read time to `now - lastTypingAt < 5_000` (research.md §4).

**Business rule**: A row is upserted per `(scopeType, scopeId, userId)`
— add a uniqueness index `by_scope_and_user` to support the upsert.

## calls

FR-023/FR-027/FR-029/FR-032. A call is scoped to either a voice channel
or a DM thread.

| Field | Type | Notes |
|---|---|---|
| `_id` | `Id<"calls">` | |
| `scopeType` | `"channel" \| "thread"` | |
| `scopeId` | `Id<"channels"> \| Id<"directMessageThreads">` | |
| `startedAt` | `number` | |
| `endedAt` | `number \| null` | Set when the last participant leaves, or the channel is deleted (FR-032) |

**Indexes**: `by_scope_active` (`scopeType`, `scopeId`, `endedAt`) — find
or create the active call for a channel/thread.

**Lifecycle correction**: `endedAt` is set explicitly on voluntary
departure (when no other *connected* participant remains — see
`callParticipants` below) or on channel deletion (FR-032), but a call
with zero connected participants can otherwise sit with `endedAt: null`
indefinitely if everyone disconnected without calling `leave()`. Rather
than adding a scheduled cleanup job (rejected, Simplicity First — see
research.md §4's precedent for presence), `calls.join` lazily closes
such a stale call the next time anyone tries to join that scope, before
creating a fresh one. See
[contracts/calls-signaling.md](./contracts/calls-signaling.md) for the
exact check.

## callParticipants

FR-024 through FR-028, FR-034. `lastSeenAt` backs the 10-second
reconnect grace period (Clarifications, FR-034); a participant is
treated as departed once `now - lastSeenAt > 10_000` and no reconnect
has occurred.

| Field | Type | Notes |
|---|---|---|
| `_id` | `Id<"callParticipants">` | |
| `callId` | `Id<"calls">` | |
| `userId` | `Id<"users">` | |
| `joinedAt` | `number` | |
| `micOn` | `boolean` | FR-025 |
| `cameraOn` | `boolean` | FR-025 |
| `speaking` | `boolean` | FR-026; updated from local audio-level detection |
| `lastSeenAt` | `number` | Liveness heartbeat while connected (FR-034) |
| `leftAt` | `number \| null` | Set on voluntary leave or grace-period expiry |

**Indexes**: `by_call` (`callId`) — call roster / video tiles;
`by_call_and_user` (unique among active rows, `callId`, `userId`) —
join/leave/toggle mutations; `by_user_active` (`userId`, `leftAt`) —
enforce "one active call per user" (research.md / spec Assumptions:
joining a new voice channel leaves the previous one).

**Validation/business rules**: At most 4 **connected** rows per `callId`
(FR-024) — join is rejected once a call is full — where "connected"
means `leftAt === null && now - lastSeenAt <= 10_000`, the same
definition `callParticipants.listForCall` computes for its `connected`
field, **not** raw `leftAt: null`. Using the looser raw definition would
let a participant who silently disconnected (crashed tab, no explicit
`leave()`) permanently occupy a slot forever. `calls.join` is idempotent:
if the caller already has a connected row on the call they're joining,
it's returned unchanged rather than replaced. Joining a *different* call
auto-sets `leftAt` on the user's other connected `callParticipants` row,
if any (spec Assumption: one active call per user). See
[contracts/calls-signaling.md](./contracts/calls-signaling.md) for the
full `calls.join` logic.

## signals

Research.md §5 — WebRTC SDP/ICE relay, consumed then deleted.

| Field | Type | Notes |
|---|---|---|
| `_id` | `Id<"signals">` | |
| `callId` | `Id<"calls">` | |
| `fromUserId` | `Id<"users">` | |
| `toUserId` | `Id<"users">` | |
| `kind` | `"offer" \| "answer" \| "ice-candidate"` | |
| `payload` | `string` | JSON-encoded SDP or ICE candidate |
| `createdAt` | `number` | |

**Indexes**: `by_recipient` (`toUserId`, `callId`) — a client subscribes
to signals addressed to it for the current call.

**Lifecycle**: A row is deleted by the recipient's client immediately
after it applies the payload (mutation `signals.consume`), keeping the
table's steady-state size proportional to in-flight signaling only.
