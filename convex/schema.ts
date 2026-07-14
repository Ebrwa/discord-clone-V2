import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

// The complete schema for the feature — all tables defined in one pass,
// including calls/callParticipants/signals whose mutations arrive in User
// Story 2, because User Story 4's deletion cascades query them (plan.md
// Setup-phase note). Tables, fields, and indexes follow data-model.md.
//
// data-model.md writes nullable fields as `T | null`; in Convex the
// idiomatic encoding is v.optional() (absent field), used throughout here.
// "unique" indexes in data-model.md are invariants the mutations enforce
// by check-then-write — Convex indexes do not enforce uniqueness natively.
export default defineSchema({
  ...authTables,

  // Convex Auth's own users table, redefined inline to carry this app's
  // profile fields (research.md §2): name = display name, image = avatar.
  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
  }).index("email", ["email"]),

  presence: defineTable({
    userId: v.id("users"),
    lastActiveAt: v.number(),
  }).index("by_user", ["userId"]),

  servers: defineTable({
    name: v.string(),
    imageUrl: v.optional(v.string()),
    ownerId: v.id("users"),
    inviteCode: v.string(),
    createdAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_invite_code", ["inviteCode"]),

  serverMembers: defineTable({
    serverId: v.id("servers"),
    userId: v.id("users"),
    joinedAt: v.number(),
  })
    .index("by_server", ["serverId"])
    .index("by_server_and_user", ["serverId", "userId"])
    .index("by_user", ["userId"]),

  channels: defineTable({
    serverId: v.id("servers"),
    name: v.string(),
    type: v.union(v.literal("text"), v.literal("voice")),
    createdAt: v.number(),
  }).index("by_server", ["serverId"]),

  messages: defineTable({
    channelId: v.id("channels"),
    authorId: v.id("users"),
    content: v.string(),
    createdAt: v.number(),
    editedAt: v.optional(v.number()),
  }).index("by_channel_and_time", ["channelId", "createdAt"]),

  directMessageThreads: defineTable({
    // Canonical pair ordering: userAId < userBId by ID string comparison,
    // so by_pair yields exactly one row per pair.
    userAId: v.id("users"),
    userBId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_pair", ["userAId", "userBId"])
    .index("by_user_a", ["userAId"])
    .index("by_user_b", ["userBId"]),

  directMessages: defineTable({
    threadId: v.id("directMessageThreads"),
    authorId: v.id("users"),
    content: v.string(),
    createdAt: v.number(),
    editedAt: v.optional(v.number()),
  }).index("by_thread_and_time", ["threadId", "createdAt"]),

  typingIndicators: defineTable({
    scopeType: v.union(v.literal("channel"), v.literal("thread")),
    scopeId: v.union(v.id("channels"), v.id("directMessageThreads")),
    userId: v.id("users"),
    lastTypingAt: v.number(),
  })
    .index("by_scope", ["scopeType", "scopeId"])
    .index("by_scope_and_user", ["scopeType", "scopeId", "userId"]),

  calls: defineTable({
    scopeType: v.union(v.literal("channel"), v.literal("thread")),
    scopeId: v.union(v.id("channels"), v.id("directMessageThreads")),
    startedAt: v.number(),
    endedAt: v.optional(v.number()),
  }).index("by_scope_active", ["scopeType", "scopeId", "endedAt"]),

  callParticipants: defineTable({
    callId: v.id("calls"),
    userId: v.id("users"),
    joinedAt: v.number(),
    micOn: v.boolean(),
    cameraOn: v.boolean(),
    speaking: v.boolean(),
    lastSeenAt: v.number(),
    leftAt: v.optional(v.number()),
  })
    .index("by_call", ["callId"])
    .index("by_call_and_user", ["callId", "userId"])
    .index("by_user_active", ["userId", "leftAt"]),

  signals: defineTable({
    callId: v.id("calls"),
    fromUserId: v.id("users"),
    toUserId: v.id("users"),
    kind: v.union(
      v.literal("offer"),
      v.literal("answer"),
      v.literal("ice-candidate"),
    ),
    payload: v.string(),
    createdAt: v.number(),
  }).index("by_recipient", ["toUserId", "callId"]),
});
