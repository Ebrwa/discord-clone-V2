# Contract: Direct Messages

Convex functions in `convex/directMessageThreads.ts`,
`convex/directMessages.ts`, `convex/typingIndicators.ts` (thread scope).
Authorization uses `requireThreadParticipant(ctx, threadId)` — throws
unless the caller is `userAId` or `userBId` on the thread.

## `directMessageThreads.openOrGet` (mutation)

- **Args**: `{ otherUserId: Id<"users"> }`
- **Returns**: `Id<"directMessageThreads">`
- **Auth**: caller must share at least one server with `otherUserId` —
  checked via `serverMembers.by_user` on both sides at call time only
  (FR-021; per Clarifications, this check is not re-verified later).
- **Behavior**: Returns the existing thread via `by_pair` if one exists;
  otherwise creates it with canonical `(userAId, userBId)` ordering.
- **Satisfies**: FR-021.

## `directMessages.send` / `.edit` / `.deleteMessage` (mutations)

- Same shape, validation, and author-only edit/delete rules as
  `messages.*` (see [channels-messages.md](./channels-messages.md)), but
  scoped by `threadId` and authorized with `requireThreadParticipant`
  instead of `requireServerMember`.
- **Satisfies**: FR-022, FR-033 (no shared-server re-check on send/edit/
  delete — only thread participancy, which never changes after
  creation).

## `directMessages.list` (paginated query)

- **Args**: `{ threadId: Id<"directMessageThreads">, paginationOpts: PaginationOpts }`
- **Returns**: Same shape as `messages.list`, via `by_thread_and_time`.
- **Auth**: `requireThreadParticipant`.
- **Satisfies**: FR-022, FR-019 (DMs share the same pagination behavior).

## `directMessageThreads.listForCurrentUser` (query)

- **Args**: none
- **Returns**: `Array<{ _id, otherUser: { _id, name, image }, lastMessageAt }>`
- **Auth**: any authenticated user; unions `by_user_a`/`by_user_b` for
  the caller.

## `typingIndicators.setTyping` / `.listForScope` (thread scope)

- Identical contract to the channel-scoped versions in
  [channels-messages.md](./channels-messages.md), with
  `scopeType: "thread"` and `requireThreadParticipant` in place of
  `requireServerMember`.
- **Satisfies**: FR-020 (applies uniformly to channels and DMs).
