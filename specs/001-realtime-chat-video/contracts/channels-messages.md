# Contract: Channels & Channel Messages

Convex functions in `convex/channels.ts`, `convex/messages.ts`,
`convex/typingIndicators.ts` (channel scope). All require
`requireServerMember(ctx, serverId)` unless noted otherwise.

## `channels.create` (mutation)

- **Args**: `{ serverId: Id<"servers">, name: string, type: "text" | "voice" }`
- **Auth**: `requireServerOwner`.
- **Satisfies**: FR-013.

## `channels.rename` (mutation)

- **Args**: `{ channelId: Id<"channels">, name: string }`
- **Auth**: `requireServerOwner` (resolved via the channel's `serverId`).
- **Satisfies**: FR-013.

## `channels.deleteChannel` (mutation)

- **Args**: `{ channelId: Id<"channels"> }`
- **Auth**: `requireServerOwner`.
- **Behavior**: Deletes all `messages` for the channel (FR-014); if
  `type: "voice"`, ends any active `calls` row for it and marks all its
  `callParticipants` as left (FR-032).
- **Satisfies**: FR-013, FR-014, FR-032, User Story 4 Acceptance
  Scenario 10.

## `channels.listForServer` (query)

- **Args**: `{ serverId: Id<"servers"> }`
- **Returns**: `Array<{ _id, name, type }>`
- **Auth**: `requireServerMember`.
- **Satisfies**: FR-012.

## `messages.send` (mutation)

- **Args**: `{ channelId: Id<"channels">, content: string }`
- **Auth**: `requireServerMember` (via the channel's `serverId`).
- **Validation**: `content` non-empty after trim.
- **Returns**: `Id<"messages">`
- **Satisfies**: FR-015, FR-016.

## `messages.edit` (mutation)

- **Args**: `{ messageId: Id<"messages">, content: string }`
- **Auth**: caller must be the message's `authorId`.
- **Behavior**: Sets `content` and `editedAt = now`.
- **Satisfies**: FR-017.

## `messages.deleteMessage` (mutation)

- **Args**: `{ messageId: Id<"messages"> }`
- **Auth**: caller must be the message's `authorId`.
- **Satisfies**: FR-018.

## `messages.list` (paginated query)

- **Args**: `{ channelId: Id<"channels">, paginationOpts: PaginationOpts }`
- **Returns**: Convex `PaginationResult` of
  `{ _id, authorId, content, createdAt, editedAt }`, newest-first via
  `by_channel_and_time` (descending).
- **Auth**: `requireServerMember`.
- **Satisfies**: FR-019, SC-004.

## `typingIndicators.setTyping` (mutation)

- **Args**: `{ scopeType: "channel", scopeId: Id<"channels"> }`
- **Auth**: `requireServerMember`.
- **Behavior**: Upserts `(scopeType, scopeId, callerId)` with
  `lastTypingAt = now`. Called on keystroke, client-debounced (~2s).
- **Satisfies**: FR-020.

## `typingIndicators.listForScope` (query)

- **Args**: `{ scopeType: "channel", scopeId: Id<"channels"> }`
- **Returns**: `Array<{ userId, name }>` filtered to
  `now - lastTypingAt < 5_000`, excluding the caller.
- **Auth**: `requireServerMember`.
- **Satisfies**: FR-020.
