---

description: "Task list for Real-Time Chat & Video Calling Platform (Discord-style)"
---

# Tasks: Real-Time Chat & Video Calling Platform (Discord-style)

**Input**: Design documents from `specs/001-realtime-chat-video/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: Full TDD was not requested. Test tasks included below are limited to what the project constitution (`.specify/memory/constitution.md`, Principle VI — Testable Seams) mandates: a smoke test for the send-message flow, a smoke test for the join-call flow, and unit tests for the framework-agnostic WebRTC/authorization logic research.md §9 already committed the plan to. No other contract/integration test suite is generated.

**Organization**: Tasks are grouped by user story (spec.md priorities P1–P4) to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Maps the task to a user story (US1–US4) for traceability
- Every task names its exact file path(s)

## Path Conventions

Single repository (per plan.md Structure Decision): `convex/` at repo root for backend functions, `src/` at repo root for the Vite/React app, `tests/` at repo root for Vitest/`convex-test`/React Testing Library.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization — no feature code yet.

- [X] T001 Initialize the Vite + React 18 + TypeScript project at the repo root (`package.json`, `vite.config.ts`, `tsconfig.json` with `strict: true`, `moduleResolution: "Bundler"`, `skipLibCheck: true` per research.md §2)
- [X] T002 Initialize Convex in the project (`npx convex dev` scaffold), creating `convex/` with its default `_generated/` output, and add `convex`@1.42.1 as a dependency per research.md §2/§3
- [X] T003 [P] Configure Tailwind CSS: `tailwind.config.ts`, `postcss.config.js`, `src/index.css`, and the dark-theme design tokens described in research.md §8 (no light-mode toggle)
- [X] T004 [P] Configure linting/formatting (ESLint + TypeScript strict rules) at the repo root
- [X] T005 Set up the React Router v6 skeleton: `src/main.tsx`, `src/App.tsx`, `src/router.tsx` with placeholder routes for every page listed in plan.md's Project Structure
- [X] T006 Configure test tooling: `vitest.config.ts`, `convex-test` setup, and React Testing Library setup (`tests/` directory structure: `unit/`, `convex/`, `components/`)
- [X] T007 [P] Add `.env.local.example` documenting `VITE_CONVEX_URL` and any Convex Auth env vars (never commit `.env.local` itself — already covered by `.gitignore`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Infrastructure every user story depends on.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T008 Define the complete `convex/schema.ts` in one pass — **all 12 tables** from [data-model.md](./data-model.md) (`...authTables` spread + redefined `users`, `presence`, `servers`, `serverMembers`, `channels`, `messages`, `directMessageThreads`, `directMessages`, `typingIndicators`, `calls`, `callParticipants`, `signals`) with every index listed there. Per plan.md's Setup-phase note: `calls`/`callParticipants` must be defined here even though their mutations aren't implemented until User Story 2, since User Story 4's deletion cascades reference them.
- [X] T009 Set up Convex Auth per research.md §2: `convex/auth.config.ts`, `convex/auth.ts` (Password provider via `@convex-dev/auth/providers/Password`), `convex/http.ts` (`auth.addHttpRoutes`), and the required `SITE_URL`/JWT env vars
- [X] T010 [P] Implement `convex/lib/authz.ts`: `requireUser` (wraps `getAuthUserId`), `requireServerMember`, `requireServerOwner`, `requireThreadParticipant`, and `sharesContextWith` (shared server, DM thread, or shared active call — [contracts/users-auth.md](./contracts/users-auth.md))
- [X] T011 [P] Implement `convex/users.ts`: `getCurrentUser`, `updateProfile`, `getProfiles` (scoped via `sharesContextWith`) per [contracts/users-auth.md](./contracts/users-auth.md)
- [X] T012 [P] Implement `convex/presence.ts`: `heartbeat`, `getStatuses` (scoped via `sharesContextWith`) per [contracts/users-auth.md](./contracts/users-auth.md)
- [X] T013 [P] Implement `src/hooks/usePresenceHeartbeat.ts` calling `presence.heartbeat` on a ~10s interval (research.md §4)
- [X] T014 Build the React auth shell: wrap `src/main.tsx`/`src/App.tsx` with `ConvexAuthProvider`, implement `src/routes/LoginPage.tsx` and `src/routes/SignupPage.tsx` using `useAuthActions`/`flow` (research.md §2), and add a route guard redirecting unauthenticated users to login (depends on T009). The signup form MUST include a display-name field, calling `users.updateProfile` (T011) with that name immediately after account creation succeeds — FR-002 requires the display name to exist as soon as signup completes (spec.md Acceptance Scenario 1), not just be settable later.
- [X] T015 [P] Build a profile settings UI (e.g. `src/components/settings/ProfileSettingsModal.tsx`) letting a logged-in user change their display name and avatar at any time by calling `users.updateProfile` (T011) — this is the ongoing-edit half of FR-002; T014 only covers the one-time signup capture.
- [X] T016 [P] Unit test `convex/lib/authz.ts` helpers in `tests/unit/authz.test.ts` (constitution Principle VI; depends on T010)

**Checkpoint**: App builds and runs; a user can sign up with a display name, log in, edit their profile, and see an empty authenticated shell. Foundation ready for user story work.

---

## Phase 3: User Story 1 - Join a Server and Chat in Real Time (Priority: P1) 🎯 MVP

**Goal**: Sign up, create/join a server via invite link, and exchange real-time text messages in its default `#general` channel — with edit/delete, typing indicators, infinite scroll, and a presence-aware member sidebar.

**Independent Test**: Two accounts; one creates a server and shares its invite link, the other joins; both send/edit/delete messages and see updates within seconds, with no manual refresh (spec.md Acceptance Scenarios 1–10).

- [X] T017 [US1] Implement `convex/servers.ts`: `create` (atomic: server + owner `serverMembers` row + default `#general` channel + `inviteCode`), `getInviteCode`, `regenerateInvite`, `listForCurrentUser` per [contracts/servers.md](./contracts/servers.md)
- [X] T018 [P] [US1] Implement `convex/serverMembers.ts`: `joinByInvite`, `leave` (rejects for the owner), `list` per [contracts/servers.md](./contracts/servers.md)
- [X] T019 [P] [US1] Implement `convex/channels.ts`: `listForServer` per [contracts/channels-messages.md](./contracts/channels-messages.md)
- [X] T020 [US1] Implement `convex/messages.ts`: `send`, `edit`, `deleteMessage`, `list` (paginated, newest-first via `by_channel_and_time`) per [contracts/channels-messages.md](./contracts/channels-messages.md)
- [X] T021 [P] [US1] Implement `convex/typingIndicators.ts`: `setTyping`, `listForScope` — generic over `scopeType: "channel" | "thread"` from the start per [contracts/channels-messages.md](./contracts/channels-messages.md), so User Story 3 can reuse it without changes
- [X] T022 [US1] Build `src/routes/ServerPage.tsx` and `src/components/layout/{ServerRail,ChannelSidebar,MemberList}.tsx`: wire `serverMembers.list` + presence for the online-status member sidebar (FR-008), **and** wire `channels.listForServer` (T019) into `ChannelSidebar` to render the actual channel list (FR-012) — both lists live in this task, not just members.
- [X] T023 [US1] Build `src/routes/ChannelView.tsx` and `src/components/chat/{MessageList,MessageItem,MessageComposer}.tsx`: `usePaginatedQuery` infinite scroll, send/edit/delete UI, "edited" marker display. `MessageItem` MUST resolve each message's author display name/avatar via a batched `users.getProfiles` (T011) call keyed on the visible messages' `authorId`s (FR-016) — `messages.list` intentionally returns only `authorId`, not denormalized profile fields, so this join happens client-side, not by adding name/avatar columns to `messages`.
- [X] T024 [P] [US1] Implement `src/hooks/useTypingIndicator.ts` and `src/components/chat/TypingIndicator.tsx`
- [X] T025 [US1] Build `src/components/servers/{CreateServerModal,InviteModal}.tsx` and `src/routes/InviteLandingPage.tsx` (create server, view/copy/regenerate invite link, accept-invite flow)
- [X] T026 [US1] Smoke test the real send-message path in `tests/convex/messages.smoke.test.ts` using `convex-test` (constitution Principle VI, non-negotiable for this flow)
- [X] T027 [P] [US1] Component smoke test in `tests/components/MessageComposer.smoke.test.tsx` (React Testing Library) exercising the send action through real component code

**Checkpoint**: User Story 1 fully functional and independently testable/demoable — a working real-time chat product on its own.

---

## Phase 4: User Story 2 - Voice and Video Calls in a Server (Priority: P2)

**Goal**: Join a voice channel's live call, see/hear other connected members (up to 4), toggle mic/camera, see mute/speaking state, and leave — with the channel list showing who's connected.

**Independent Test**: Two members join the same voice channel from separate sessions; they connect, toggle mic/camera, observe each other's state, and leave (spec.md Acceptance Scenarios 1–6), independent of DM functionality.

- [X] T028 [US2] Implement `convex/calls.ts`: `join` (idempotent, staleness-based fullness/zombie-call cleanup per [contracts/calls-signaling.md](./contracts/calls-signaling.md)), `getActiveForScope`
- [X] T029 [P] [US2] Implement `convex/callParticipants.ts`: `leave`, `heartbeat`, `setMediaState`, `listForCall` per [contracts/calls-signaling.md](./contracts/calls-signaling.md)
- [X] T030 [P] [US2] Implement `convex/signals.ts`: `send`, `listForCurrentUser`, `consume` per [contracts/calls-signaling.md](./contracts/calls-signaling.md)
- [X] T031 [US2] Implement `src/lib/webrtc/peerConnection.ts`: `RTCPeerConnection` factory with STUN-only config, local track attachment, and the perfect-negotiation flags (`makingOffer`/`ignoreOffer`/`isSettingRemoteAnswerPending`) per research.md §7
- [X] T032 [US2] Implement `src/lib/webrtc/signaling.ts`: translates `signals` rows to/from SDP/ICE calls on a peer connection, plus the `restartIce()` trigger on `iceConnectionState === "failed"` per research.md §7
- [X] T033 [US2] Implement `src/hooks/useCall.ts` (depends on T028–T032): (a) the peer-connection reconciliation loop fully specified in research.md §10 — diff `callParticipants.listForCall` against a `Map<Id<"users">, RTCPeerConnection>`, create on arrival, close on departure, exclude self; **and** (b) a `callParticipants.heartbeat` interval (every 3-5s, mirroring `usePresenceHeartbeat`'s pattern from T013), called for as long as the local participant is connected. Without (b), `lastSeenAt` never advances and every participant would appear to disconnect ~10s after joining regardless of actual connection state — this is what makes FR-034/SC-010's reconnect grace period actually work, not just the server-side check in T028.
- [X] T034 [US2] Build `src/routes/VoiceChannelView.tsx` and `src/components/calls/{CallView,VideoTile,CallControls}.tsx`
- [X] T035 [US2] Wire the "who's connected" indicator into `ChannelSidebar` using `calls.getActiveForScope` + `callParticipants.listForCall` (FR-028)
- [X] T036 [P] [US2] Unit test `src/lib/webrtc/peerConnection.ts`, `signaling.ts`, and the `useCall.ts` reconciliation diff in `tests/unit/webrtc/` using a mocked `RTCPeerConnection` (constitution Principle VI)
- [X] T037 [US2] Smoke test the real join-call path in `tests/convex/calls.smoke.test.ts` using `convex-test` (constitution Principle VI, non-negotiable for this flow)

**Checkpoint**: User Stories 1 and 2 both independently functional — chat and calls both demoable.

---

## Phase 5: User Story 3 - Direct Messages Between Members (Priority: P3)

**Goal**: Open a private 1:1 conversation with a shared-server member, exchange real-time messages with the same edit/delete/typing behavior as a channel, and start a 1:1 video call from it.

**Independent Test**: Two users sharing a server open a DM, exchange/edit/delete messages, and start a video call from the DM — reusing User Story 1's message UI and User Story 2's call machinery (spec.md Acceptance Scenarios 1–4).

- [X] T038 [US3] Implement `convex/directMessageThreads.ts`: `openOrGet` (shared-server check at creation time only, per FR-021/FR-033), `listForCurrentUser` per [contracts/direct-messages.md](./contracts/direct-messages.md)
- [X] T039 [P] [US3] Implement `convex/directMessages.ts`: `send`, `edit`, `deleteMessage`, `list` (mirrors `messages.ts`) per [contracts/direct-messages.md](./contracts/direct-messages.md)
- [X] T040 [US3] Build `src/routes/DirectMessagePage.tsx`, reusing `MessageList`/`MessageComposer`/`TypingIndicator` (US1, including the `users.getProfiles` author-resolution pattern from T023) for the thread and `useCall`/`CallView` (US2, `scopeType: "thread"`) for the video-call button
- [X] T041 [P] [US3] Build the DM list UI (e.g. `src/components/layout/DirectMessageList.tsx`) surfaced alongside the server rail

**Checkpoint**: User Stories 1–3 all independently functional.

---

## Phase 6: User Story 4 - Server and Channel Administration (Priority: P4)

**Goal**: Owner renames the server, creates/renames/deletes channels, removes members, and deletes the entire server — with non-owner actions denied and active calls torn down correctly on cascade.

**Independent Test**: Using a server from User Story 1, the owner renames it, manages channels, removes a member (including one mid-call), and deletes the server; a non-owner's attempts at the same actions are denied (spec.md Acceptance Scenarios 1–10).

- [X] T042 [US4] Extend `convex/servers.ts` with `rename`, `deleteServer` (cascades: channels, messages, serverMembers, active calls/callParticipants — [contracts/servers.md](./contracts/servers.md))
- [X] T043 [P] [US4] Extend `convex/channels.ts` with `create`, `rename`, `deleteChannel` (cascades: messages, and for voice channels, active calls/callParticipants — FR-032, [contracts/channels-messages.md](./contracts/channels-messages.md))
- [X] T044 [P] [US4] Extend `convex/serverMembers.ts` with `remove` (immediately ends any active call the target is connected to — FR-010, [contracts/servers.md](./contracts/servers.md))
- [X] T045 [US4] Build `src/components/servers/ServerSettingsModal.tsx`: rename server, delete server, member list with remove action (owner-only UI, hidden/disabled for non-owners)
- [X] T046 [P] [US4] Add owner-only channel create/rename/delete controls to `ChannelSidebar`

**Checkpoint**: All four user stories independently functional — full feature set complete.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T047 [P] Walk through all four scenarios in [quickstart.md](./quickstart.md) end-to-end and fix any issues found
- [ ] T048 [P] Pass over dark-theme visual consistency across all components (Tailwind tokens, research.md §8)
- [ ] T049 Run the full test suite (`test:convex`, `test:unit`, `test:components`) and confirm the constitution-mandated smoke tests are green
- [ ] T050 [P] Write repo `README.md` with setup instructions (env vars, `npx convex dev`, `npm run dev`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies.
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories. `schema.ts` (T008) defines all 12 tables in one pass, including `calls`/`callParticipants`/`directMessageThreads`/`directMessages`, even though their mutations arrive in later phases.
- **User Story 1 (Phase 3)**: Depends on Foundational only.
- **User Story 2 (Phase 4)**: Depends on Foundational only — independently testable without US1's UI, though a real demo needs a server/voice-channel to join (from US1).
- **User Story 3 (Phase 5)**: Depends on Foundational; reuses US1's message components and US2's `useCall`/call backend as-is (no new call logic).
- **User Story 4 (Phase 6)**: Depends on Foundational; its deletion-cascade logic (T042/T043) touches `calls`/`callParticipants`, which are schema-defined since Phase 2 — no code dependency on US2's mutations actually existing, since cascading over zero rows is a no-op either way.
- **Polish (Phase 7)**: Depends on all four user stories.

### Within Each User Story

- Convex functions before the React components that call them.
- `useCall.ts` (T033) depends on `calls.ts`/`callParticipants.ts`/`signals.ts` (T028–T030) and `lib/webrtc/*` (T031–T032).
- Smoke/unit tests (constitution-mandated ones only) come after the implementation they exercise.

### Parallel Opportunities

- All Setup tasks marked [P] (T003, T004, T007).
- Foundational tasks marked [P] (T010–T013, T015, T016) — different files, no cross-dependencies except T016 on T010, T014 on T009, and T015 on T011.
- Within US1: T018, T019, T021 (different files) in parallel with each other and with T017.
- Within US2: T029, T030 in parallel with each other; T036 in parallel with T037.
- Within US3: T039 parallel with T038; T041 parallel with T040.
- Within US4: T043, T044 parallel with T042 and each other.
- Once Foundational completes, US1 and US2's *backend* tasks (T017–T021, T028–T030) could technically start in parallel across two developers, though US2's frontend (T031–T035) benefits from US1's `ChannelSidebar` (T022) already existing to attach the "who's connected" indicator (T035).

---

## Parallel Example: Foundational Phase

```bash
# Launch foundational [P] tasks together once T008/T009 are done:
Task: "Implement convex/lib/authz.ts per contracts/users-auth.md"
Task: "Implement convex/users.ts per contracts/users-auth.md"
Task: "Implement convex/presence.ts per contracts/users-auth.md"
Task: "Implement src/hooks/usePresenceHeartbeat.ts"
```

## Parallel Example: User Story 1

```bash
# Launch independent US1 backend tasks together:
Task: "Implement convex/serverMembers.ts per contracts/servers.md"
Task: "Implement convex/channels.ts listForServer per contracts/channels-messages.md"
Task: "Implement convex/typingIndicators.ts per contracts/channels-messages.md"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational (blocks everything).
3. Complete Phase 3: User Story 1.
4. **STOP and VALIDATE**: run quickstart.md Scenario 1 end-to-end; confirm `messages.smoke.test.ts` passes.
5. Deploy/demo — this is a complete, working real-time chat product.

### Incremental Delivery

1. Setup + Foundational → foundation ready, app builds and runs (login/signup, with display name, plus profile editing).
2. Add User Story 1 → validate → demo (MVP).
3. Add User Story 2 → validate (quickstart Scenario 2, `calls.smoke.test.ts`) → demo.
4. Add User Story 3 → validate (quickstart Scenario 3) → demo.
5. Add User Story 4 → validate (quickstart Scenario 4) → demo.
6. Polish.

Each story adds value without breaking previously-shipped stories, per the constitution's Incremental Delivery principle — the app builds and runs after every phase above.

### Suggested MVP Scope

**User Story 1 only** (T001–T027): a fully working real-time text-chat product — servers, invite links, the default channel, real-time messages with edit/delete/typing/infinite scroll, and a presence-aware member sidebar. Everything else (calls, DMs, admin) is additive.
