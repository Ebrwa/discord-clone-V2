# Implementation Plan: Real-Time Chat & Video Calling Platform (Discord-style)

**Branch**: `001-realtime-chat-video` | **Date**: 2026-07-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-realtime-chat-video/spec.md`

## Summary

Build a Discord-style real-time chat and video calling app: users sign up,
create/join servers via invite links, chat in real time in text channels
and DMs (edit/delete, typing indicators, infinite scroll), and hold 2-4
person voice/video calls in voice channels or from a DM. Frontend is a
single-page React + TypeScript app (Vite, Tailwind, React Router) backed
entirely by Convex — Convex queries give reactive, subscription-based
real-time updates for messages/presence/servers/channels, Convex mutations
handle all writes, and Convex Auth (password provider) handles sign-up/
login. Voice/video calls use native browser WebRTC in a full-mesh topology
(direct peer connections between every pair of the ≤4 participants), with
SDP/ICE signaling relayed through a Convex `signals` table instead of a
separate signaling server, and Google's public STUN servers for NAT
traversal (no TURN server in v1).

## Technical Context

**Language/Version**: TypeScript 5.x in strict mode (frontend and Convex functions); Node.js 20+ for tooling

**Primary Dependencies**: React 18, Vite, Tailwind CSS, React Router v6, `convex` (database, queries/mutations, real-time subscriptions), `@convex-dev/auth` (password provider). No component library. No WebRTC SDK — native `RTCPeerConnection` only.

**Storage**: Convex (schema-defined document tables; see [data-model.md](./data-model.md)) — no separate database

**Testing**: Vitest (unit tests for framework-agnostic logic: WebRTC session/signaling helpers, authorization helper functions) + React Testing Library (component-level smoke test for the send-message flow) + `convex-test` (smoke tests exercising real Convex mutations/queries, e.g. send-message and join-call, against a simulated Convex backend)

**Target Platform**: Modern evergreen desktop web browsers with WebRTC support (Chrome, Firefox, Edge, Safari), served as a static Vite build; Convex-hosted backend (cloud deployment)

**Project Type**: Web application — single repository, Vite app at the root with a `convex/` backend-functions directory (not a separate frontend/backend project split, since Convex functions are colocated in one repo per the user's specified structure)

**Performance Goals**: Message delivery to other viewers within 2s (SC-002); presence change visible within 5s (SC-006); mic/camera/speaking-state changes reflected within 1s (SC-008); ≥95% of up-to-4-participant call join attempts succeed in establishing two-way audio/video (SC-007)

**Constraints**: No TURN server — calls between peers on strict/symmetric NAT networks may fail to connect (documented limitation, not solved in v1); full-mesh WebRTC topology, which bounds practical call size at 4 participants (6 simultaneous peer connections at capacity); STUN-only NAT traversal via `stun:stun.l.google.com:19302`; messages are plain text only, no attachments (per spec Out of Scope)

**Scale/Scope**: Student-project scale — small number of concurrent users per server; call participant cap of 4 (spec FR-024); channel history scroll depth of at least 500 messages without degradation (SC-004); no defined cap on servers/channels/users beyond usability (spec Assumptions)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
|---|---|---|
| I. Simplicity First | Every dependency (React, Vite, Tailwind, React Router, Convex, `@convex-dev/auth`, Vitest, React Testing Library, `convex-test`) is named explicitly in this plan; no component library, no WebRTC SDK, no state-management library beyond Convex's own reactive queries. | PASS |
| II. Real-Time Correctness | Messages, servers, channels, membership, presence, and typing indicators are all read through Convex `useQuery` (reactive subscriptions) — never polled or refreshed manually. The presence/typing *heartbeat* is a periodic **write** (a liveness signal, analogous to a keep-alive), not a UI polling read; every UI surface still subscribes reactively to the resulting table. WebRTC signaling is also exchanged via a Convex table read through `useQuery`, so signaling delivery is push-based, not polled. | PASS |
| III. Type Safety End-to-End | TypeScript strict mode across `src/` and `convex/`. All database access goes through `convex/schema.ts`-defined tables and generated `Doc`/`Id` types — no untyped/raw queries. | PASS |
| IV. Security Basics | Every Convex query/mutation must call a shared authorization helper (see [data-model.md](./data-model.md) / [contracts/](./contracts/)) that validates the caller's identity via Convex Auth and checks the caller is a member (or owner, where required) of the resource before reading/writing it. This is a mandatory pattern enforced in every function, not optional per-endpoint. | PASS (design mandate carried into contracts + tasks) |
| V. Incremental Delivery | Tasks are organized so the app builds and runs after each user story (US1 chat → US2 calls → US3 DMs → US4 admin), per [spec.md](./spec.md) priorities. | PASS |
| VI. Testable Seams | WebRTC connection/signaling logic and authorization helpers live in plain TypeScript modules (`src/lib/`, `convex/lib/`) separate from React components and Convex handlers, so they're unit-testable without rendering UI or opening real media devices. Smoke tests: a `convex-test` mutation test drives the real send-message path end-to-end; a `convex-test` test drives the real join-call path (participant record creation + signaling table writes) using a mocked `RTCPeerConnection` in the browser-side unit test, since headless test environments cannot access real camera/microphone hardware. | PASS |

No violations — the Complexity Tracking table below is not applicable.

**Post-Phase 1 re-check**: data-model.md and contracts/ introduced no
new dependencies or libraries, and every table/function in the design
routes through the same `requireServerMember`/`requireServerOwner`/
`requireThreadParticipant` authorization helpers and Convex's reactive
query/mutation model described above. All six gates still PASS
unchanged.

**Post-audit correction (2026-07-14)**: an audit of these artifacts
found `users.getProfiles` and `presence.getStatuses` had no
resource-scoping check at all (any authenticated caller could query any
other user's profile/presence by ID), inconsistent with every other
function's use of the helpers above and with FR-003's explicit shared-
context scoping. Both now call a new `sharesContextWith(ctx, userIds)`
helper in `convex/lib/authz.ts` (see
[contracts/users-auth.md](./contracts/users-auth.md)). Principle IV's
Result above remains PASS, but this correction is recorded here since it
closes a real gap the initial pass missed.

## Project Structure

### Documentation (this feature)

```text
specs/001-realtime-chat-video/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md         # Phase 1 output (/speckit-plan command)
├── quickstart.md         # Phase 1 output (/speckit-plan command)
├── contracts/            # Phase 1 output (/speckit-plan command)
│   ├── users-auth.md        # includes presence
│   ├── servers.md
│   ├── channels-messages.md  # includes channel-scoped typing indicators
│   ├── direct-messages.md    # includes thread-scoped typing indicators
│   └── calls-signaling.md
└── tasks.md              # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
convex/
├── schema.ts                # All table definitions + indexes (single source of truth)
├── auth.ts                  # Convex Auth config (password provider)
├── lib/
│   └── authz.ts             # requireUser / requireServerMember / requireServerOwner / requireThreadParticipant / sharesContextWith helpers
├── users.ts                 # profile (display name, avatar), presence queries
├── servers.ts                # create, rename, delete, list-for-user, invite code get/regenerate
├── serverMembers.ts          # join-by-invite, leave, remove, list-members
├── channels.ts                # create, rename, delete (text + voice)
├── messages.ts                 # send, edit, delete, paginated history query
├── directMessageThreads.ts     # open-or-get 1:1 thread
├── directMessages.ts           # send, edit, delete (mirrors messages.ts)
├── typingIndicators.ts          # set/clear typing, list-for-channel-or-thread
├── presence.ts                  # heartbeat mutation, online-status query
├── calls.ts                     # join/leave voice channel or DM call
├── callParticipants.ts           # mic/camera toggle, speaking state, list-for-call
└── signals.ts                     # write/subscribe WebRTC SDP + ICE payloads

src/
├── main.tsx
├── App.tsx
├── router.tsx                     # React Router route table
├── routes/
│   ├── LoginPage.tsx
│   ├── SignupPage.tsx
│   ├── ServerPage.tsx               # server rail + channel sidebar + main pane shell
│   ├── ChannelView.tsx               # text channel messages + composer
│   ├── VoiceChannelView.tsx           # voice channel call UI
│   ├── DirectMessagePage.tsx          # DM thread + optional call
│   └── InviteLandingPage.tsx          # accept-invite flow
├── components/
│   ├── layout/                        # ServerRail, ChannelSidebar, MemberList
│   ├── chat/                          # MessageList, MessageItem, MessageComposer, TypingIndicator
│   ├── calls/                          # CallView, VideoTile, CallControls
│   └── servers/                        # CreateServerModal, InviteModal, ServerSettingsModal
├── hooks/
│   ├── usePresenceHeartbeat.ts
│   ├── useTypingIndicator.ts
│   └── useCall.ts                       # wires callParticipants + signals to lib/webrtc
└── lib/
    └── webrtc/
        ├── peerConnection.ts              # RTCPeerConnection setup, STUN config, track handling
        └── signaling.ts                    # translates Convex signals rows <-> SDP/ICE calls

tests/
├── unit/
│   ├── webrtc/                            # peerConnection.ts, signaling.ts (mocked RTCPeerConnection)
│   └── authz.test.ts                       # convex/lib/authz.ts
├── convex/
│   ├── messages.smoke.test.ts               # send-message smoke test (constitution VI)
│   └── calls.smoke.test.ts                   # join-call smoke test (constitution VI)
└── components/
    └── MessageComposer.smoke.test.tsx        # component-level send-message smoke test
```

**Structure Decision**: Single repository (per user input): the Vite/React
app lives at the repository root (`src/`), Convex backend functions live
in `convex/`, and both share the root `package.json`/`tsconfig.json`/
`.env.local`. This is the template's Option 1 (single project) shape
adapted for a Convex app — there is no separate `frontend/`/`backend/`
split because Convex functions are not a conventionally-hosted backend
service, they are colocated functions deployed alongside the frontend
build.

**Setup-phase note**: `convex/schema.ts` MUST define all tables listed
above — including `calls` and `callParticipants` — in the initial Setup
phase, in one pass, rather than growing the schema story-by-story.
User Story 4's server/channel deletion cascades (FR-031/FR-032) query
`calls`/`callParticipants` directly, so those tables must already exist
in the schema by the time US4 is implemented, even though US4's own
join/leave mutations (US2) aren't written until earlier stories land.
A holistic schema also matches Convex's own model (one `defineSchema`
call for the whole app) better than a piecemeal one.

## Complexity Tracking

> No Constitution Check violations were identified; this table is
> intentionally empty.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
