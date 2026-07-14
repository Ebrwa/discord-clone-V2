# Quickstart: Real-Time Chat & Video Calling Platform

Validation scenarios proving the feature works end-to-end. Each scenario
references the acceptance scenario it validates in [spec.md](./spec.md)
and the contract functions it exercises in [contracts/](./contracts/).

## Prerequisites

- Node.js 20+, a Convex account/project (`npx convex dev` provisions a
  dev deployment), and `.env.local` populated with the Convex deployment
  URL (never committed — see plan.md Structure).
- Two browser sessions (or two browser profiles) to act as two distinct
  users, since almost every scenario needs a second participant.

## Setup

```bash
npm install
npx convex dev        # starts the Convex dev backend, watches convex/
npm run dev            # starts the Vite dev server
```

Open the printed local URL in two separate browser profiles (or one
normal + one incognito window) to sign up as **User A** and **User B**.

## Scenario 1 — Real-time server chat (User Story 1, P1)

1. As **User A**: sign up, create a server named "Test Server".
   → Confirms `servers.create` produced a server, an owner
   `serverMembers` row, and a default `#general` text channel
   (spec Acceptance Scenario 2).
2. As **User A**: open server settings, copy the invite link
   (`servers.regenerateInvite` or the code shown at creation).
3. As **User B**: sign up, open the invite link.
   → **User B** should land in "Test Server" and see `#general` and the
   member sidebar listing both users (Acceptance Scenario 3).
4. As **User A**: send a message in `#general`.
   → **User B**'s channel view updates within ~2 seconds with no manual
   refresh, showing author name/avatar/timestamp/content (Acceptance
   Scenario 4, SC-002).
5. As **User A**: edit the message.
   → **User B** sees the updated content and an "edited" marker
   (Acceptance Scenario 5, SC-005).
6. As **User A**: delete the message.
   → It disappears for **User B** (Acceptance Scenario 5).
7. As **User B**: start typing in the composer (don't send).
   → **User A** sees a typing indicator that clears after **User B**
   stops or sends (Acceptance Scenario 7).
8. As **User A**: regenerate the server's invite link, then have a third
   session try the old link.
   → The old link no longer grants access (Acceptance Scenario 9,
   `servers.regenerateInvite`).
9. As **User B**: leave the server voluntarily.
   → **User B** loses access and disappears from the sidebar
   (Acceptance Scenario 10, `serverMembers.leave`).

## Scenario 2 — Voice/video calls (User Story 2, P2)

1. As **User A**: create a voice channel (owner action —
   `channels.create` with `type: "voice"`).
2. As **User A** and **User B** (separately): join the voice channel.
   → Both browsers should establish a peer connection (grant camera/mic
   permission when prompted) and see/hear each other (Acceptance
   Scenario 1, `calls.join`).
3. Toggle **User A**'s camera off, then back on.
   → **User B** sees the video tile disappear/reappear (Acceptance
   Scenario 2).
4. Mute **User A**'s microphone.
   → **User B** sees a muted indicator; speaking while unmuted shows a
   speaking indicator (Acceptance Scenario 3).
5. As **User B**: leave the call.
   → The channel's connected-members list no longer shows **User B**
   (Acceptance Scenario 4).
6. (Optional, needs 2 more sessions) Bring total participants to 4 and
   confirm all four can see/hear one another (Acceptance Scenario 5,
   FR-024).

## Scenario 3 — Direct messages (User Story 3, P3)

1. As **User A**: open a DM with **User B** (must share "Test Server").
   → A private thread opens, visible only to the two of them
   (Acceptance Scenario 1, `directMessageThreads.openOrGet`).
2. Exchange messages in both directions; edit and delete one.
   → Same real-time/edit/delete behavior as channel messages
   (Acceptance Scenario 2).
3. As **User A**: start a video call from the DM.
   → **User B** is invited into a 1-on-1 call with the same controls as
   a voice channel call (Acceptance Scenario 3, `calls.join` with
   `scopeType: "thread"`).
4. Remove **User B** from "Test Server" (as the owner, from another
   session), or have **User B** leave — with no other shared server.
   → The DM thread from step 1 remains fully accessible to both
   (Acceptance Scenario 4, FR-033).

## Scenario 4 — Server & channel administration (User Story 4, P4)

1. As **User A** (owner): rename "Test Server".
   → **User B** sees the new name (Acceptance Scenario 1).
2. Create, then rename, a new text channel.
   → Both reflected live for **User B** (Acceptance Scenarios 2, 3).
3. Delete that channel.
   → Channel and its messages are gone for **User B** (Acceptance
   Scenario 4).
4. As **User B** (non-owner): attempt to rename the server or delete a
   channel.
   → Denied (Acceptance Scenario 6, FR-030).
5. As **User A**: attempt to leave the server as a regular member would.
   → Denied — owners cannot leave (Acceptance Scenario 7, FR-011).
6. As **User A**: remove **User B** from the server while **User B** is
   connected to a voice channel call.
   → **User B** is immediately force-disconnected from the call
   (Acceptance Scenario 9, FR-010).
7. As **User A**: delete a voice channel that has an active call.
   → The call ends immediately for all participants (Acceptance
   Scenario 10, FR-032).
8. As **User A**: delete the entire server.
   → Server, channels, and messages are gone; **User B** loses all
   access (Acceptance Scenario 8, FR-031).

## Automated smoke tests

Run the constitution-mandated smoke tests (no manual browser steps):

```bash
npm run test:convex     # convex-test: messages.smoke.test.ts, calls.smoke.test.ts
npm run test:unit        # Vitest: webrtc/*, authz.test.ts
npm run test:components  # RTL: MessageComposer.smoke.test.tsx
```

Expected: all pass, exercising the real `messages.send` and `calls.join`
code paths (see research.md §8 for why call testing mocks
`RTCPeerConnection` rather than using real media devices).
