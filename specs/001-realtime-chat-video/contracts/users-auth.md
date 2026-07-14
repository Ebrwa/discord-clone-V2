# Contract: Users & Auth

Sign-up, login, and logout are **not** hand-written Convex functions —
they go through `@convex-dev/auth`'s own generated `signIn`/`signOut`
actions (exported from `convex/auth.ts`, wired to HTTP routes via
`convex/http.ts`), invoked from React through the `useAuthActions` hook
(research.md §2):

```ts
const { signIn, signOut } = useAuthActions();
const formData = new FormData(e.currentTarget); // email, password, flow
void signIn("password", formData); // flow: "signUp" | "signIn"
```

Everything below is hand-written, in `convex/users.ts` and
`convex/presence.ts`. All functions other than `getCurrentUser` require
an authenticated Convex Auth session — resolved via `getAuthUserId(ctx)`
from `@convex-dev/auth/server` (research.md §2), which throws/returns
`null` if there is no session; a `null` result is treated as
unauthenticated and the calling function throws.

## `users.getCurrentUser` (query)

- **Args**: none
- **Returns**: `{ _id, name, image } | null` — the caller's own `users`
  row (the same table Convex Auth manages, per
  [data-model.md](../data-model.md)), or `null` if not logged in.
- **Auth**: public (used to detect logged-out state); internally calls
  `getAuthUserId(ctx)` and returns `null` rather than throwing when it's
  `null`.

## `users.updateProfile` (mutation)

- **Args**: `{ name?: string, image?: string }`
- **Returns**: `void`
- **Auth**: `getAuthUserId(ctx)` must be non-null; patches only the
  caller's own `users` row (by that ID).
- **Validation**: `name`, if provided, non-empty after trim, ≤ 50 chars.
- **Satisfies**: FR-002.

## `users.getProfiles` (query)

- **Args**: `{ userIds: Id<"users">[] }`
- **Returns**: `Array<{ _id, name, image }>`
- **Auth**: caller must be authenticated, **and** the returned array is
  filtered to only the requested IDs that share context with the caller
  per `sharesContextWith` below (FR-003's scoping) — an ID the caller
  shares no context with is silently dropped, not an error, since batch
  calls are expected to include some already-known IDs and it isn't
  worth failing the whole call over one stale one.
- **Satisfies**: FR-002 (visibility), FR-003 (scoping).

## `presence.heartbeat` (mutation)

- **Args**: none
- **Returns**: `void`
- **Auth**: caller must be authenticated; upserts the caller's own
  `presence` row's `lastActiveAt` to now.
- **Called by**: `usePresenceHeartbeat` hook on a ~10s interval while the
  app is open.
- **Satisfies**: FR-003.

## `presence.getStatuses` (query)

- **Args**: `{ userIds: Id<"users">[] }`
- **Returns**: `Array<{ userId, online: boolean }>` — `online` computed
  as `now - lastActiveAt < 30_000`.
- **Auth**: caller must be authenticated, **and** filtered the same way
  as `users.getProfiles` above — only IDs sharing context with the
  caller are included in the result.
- **Satisfies**: FR-003/FR-008/SC-006.

## Shared-context scoping (`sharesContextWith`)

Both `users.getProfiles` and `presence.getStatuses` restrict their
results to IDs the caller has an actual reason to see, per FR-003
("online/offline status to other users who share a server or DM with
them") — this closes a gap where an authenticated caller could otherwise
query any other user's profile/presence by guessing or enumerating IDs.

`convex/lib/authz.ts` exposes `sharesContextWith(ctx, targetUserIds)`,
returning the subset of `targetUserIds` for which at least one of the
following holds for the caller:

- Both are in the same `serverMembers.by_server` server (any server).
- A `directMessageThreads` row exists for the pair (`by_pair`).
- Both have an active (`leftAt: null`, within the 10s connected window —
  see `calls.join`) `callParticipants` row on the same `callId`.

This runs as a small set of indexed lookups per call, not a table scan;
for the typical batch sizes here (a channel's member list, a DM list),
this is a handful of index reads, not a performance concern.
