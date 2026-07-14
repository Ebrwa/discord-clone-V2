# Contract: Servers, Membership & Invites

Convex functions in `convex/servers.ts`, `convex/serverMembers.ts`. Every
function requires an authenticated caller; functions scoped to a specific
server additionally require the shared `authz` helpers from
`convex/lib/authz.ts`:

- `requireServerMember(ctx, serverId)` — throws unless the caller has a
  `serverMembers` row for `serverId`.
- `requireServerOwner(ctx, serverId)` — throws unless the caller's ID
  equals `servers.ownerId`.

## `servers.create` (mutation)

- **Args**: `{ name: string, imageUrl?: string }`
- **Returns**: `Id<"servers">`
- **Auth**: any authenticated user.
- **Behavior**: Creates the `servers` row (`ownerId` = caller), a
  `serverMembers` row for the caller, a default `channels` row named
  `"general"` (`type: "text"`), and a random `inviteCode`. All in one
  mutation (atomic).
- **Satisfies**: FR-004, FR-005.

## `servers.rename` (mutation)

- **Args**: `{ serverId: Id<"servers">, name: string }`
- **Auth**: `requireServerOwner`.
- **Satisfies**: FR-009.

## `servers.deleteServer` (mutation)

- **Args**: `{ serverId: Id<"servers"> }`
- **Auth**: `requireServerOwner`.
- **Behavior**: Deletes the server and cascades: all `channels` (and
  their `messages`), all `serverMembers`, and ends any active `calls`
  scoped to its voice channels (disconnecting `callParticipants`).
- **Satisfies**: FR-031, User Story 4 Acceptance Scenario 8.

## `servers.regenerateInvite` (mutation)

- **Args**: `{ serverId: Id<"servers"> }`
- **Returns**: `{ inviteCode: string }`
- **Auth**: `requireServerOwner`.
- **Behavior**: Overwrites `servers.inviteCode` with a new random token;
  the previous code no longer resolves.
- **Satisfies**: FR-007, User Story 1 Acceptance Scenario 9.

## `servers.getInviteCode` (query)

- **Args**: `{ serverId: Id<"servers"> }`
- **Returns**: `{ inviteCode: string }`
- **Auth**: `requireServerOwner` — only the owner can view/copy the
  current invite code (other members receive it out-of-band, by the
  owner sharing the resulting link).
- **Behavior**: Reads the server's current `inviteCode` without
  changing it — this is the read counterpart to `regenerateInvite`, used
  to render the "copy invite link" UI in server settings whenever the
  owner reopens it, not just at the moment of creation/regeneration.
- **Satisfies**: FR-006.

## `serverMembers.joinByInvite` (mutation)

- **Args**: `{ inviteCode: string }`
- **Returns**: `{ serverId: Id<"servers"> }`
- **Auth**: any authenticated user; looks up the server via
  `servers.by_invite_code`, throws `"Invalid invite"` if not found.
- **Behavior**: No-ops (returns existing `serverId`) if the caller is
  already a member, otherwise creates a `serverMembers` row.
- **Satisfies**: FR-006.

## `serverMembers.leave` (mutation)

- **Args**: `{ serverId: Id<"servers"> }`
- **Auth**: `requireServerMember`; additionally rejects if
  `caller.id === servers.ownerId` with a clear error (owners cannot
  leave — see `servers.deleteServer`).
- **Satisfies**: FR-011, User Story 1 Acceptance Scenario 10, User Story
  4 Acceptance Scenario 7.

## `serverMembers.remove` (mutation)

- **Args**: `{ serverId: Id<"servers">, userId: Id<"users"> }`
- **Auth**: `requireServerOwner`.
- **Behavior**: Deletes the target's `serverMembers` row; immediately
  ends (`leftAt = now`) any `callParticipants` row for that user in a
  call scoped to one of the server's channels.
- **Satisfies**: FR-010, FR-030, User Story 4 Acceptance Scenarios 5, 9.

## `serverMembers.list` (query)

- **Args**: `{ serverId: Id<"servers"> }`
- **Returns**: `Array<{ userId, name, image, online: boolean, isOwner: boolean }>`
- **Auth**: `requireServerMember`.
- **Satisfies**: FR-008.

## `servers.listForCurrentUser` (query)

- **Args**: none
- **Returns**: `Array<{ _id, name, imageUrl }>`
- **Auth**: any authenticated user; returns servers where a
  `serverMembers` row exists for the caller.
