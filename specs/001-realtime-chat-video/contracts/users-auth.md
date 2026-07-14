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
- **Auth**: caller must be authenticated. (No further restriction —
  display name/avatar are not sensitive; this batches profile lookups
  for message lists, member sidebars, etc.)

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
- **Auth**: caller must be authenticated.
- **Satisfies**: FR-003/FR-008/SC-006.
