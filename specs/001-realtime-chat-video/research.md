# Phase 0 Research: Real-Time Chat & Video Calling Platform

All Technical Context values were fully specified by the user's plan
input — there are no unresolved `NEEDS CLARIFICATION` markers. This
research instead covers the implementation-pattern decisions needed to
apply the chosen stack correctly to this feature's requirements.

> **Verification pass (2026-07-14)**: Sections 2, 3, 5, and a new
> section 9 below were fact-checked against current official
> documentation (docs.convex.dev, labs.convex.dev/auth, MDN, npm) since
> Convex Auth and WebRTC APIs move quickly. Exact package versions,
> import paths, and API signatures were added or corrected where the
> original draft was generic. Citations are inline.

## 1. Convex schema & indexing strategy

- **Decision**: One table per entity from spec's Key Entities
  (`users`, `servers`, `serverMembers`, `channels`, `messages`,
  `directMessageThreads`, `directMessages`, `typingIndicators`,
  `presence`, `calls`, `callParticipants`, `signals`, plus an
  `invites` table split out from `servers`). Every table gets a
  compound index for each query access pattern the app needs (e.g.
  `serverMembers.by_server_and_user`, `messages.by_channel_and_time`),
  rather than relying on full-table scans + filter.
- **Rationale**: Convex queries are fastest and most predictable when
  they use an index matching the query's `.withIndex()` call; the
  constitution's Type Safety principle also requires all access to go
  through the typed schema, which indexes reinforce by making the
  intended access patterns explicit and named.
- **Alternatives considered**: A denormalized single "items" table
  (rejected — defeats Convex's typed-schema benefits and the
  constitution's Simplicity principle by pushing complexity into
  application code); filtering without indexes (rejected — degrades
  as message history grows past the 500+ messages required by SC-004).

## 2. Convex Auth (password provider)

- **Decision**: Use `@convex-dev/auth` configured with only the
  Password provider.
- **Rationale**: Matches the plan's explicit instruction and the
  spec's Assumption that auth is a standard sign-up/log-in flow;
  avoids pulling in OAuth providers or a custom auth system.
- **Alternatives considered**: Rolling a custom password/session
  system (rejected — reinvents what Convex Auth already provides,
  violates Simplicity First); magic-link/OAuth (rejected — out of
  scope, adds complexity spec doesn't call for).
- **Verified exact versions & setup (2026-07-14)**:
  - Packages: `@convex-dev/auth` (latest **0.0.94** — **still beta**;
    its docs live at **labs.convex.dev/auth**, not the main
    docs.convex.dev site) plus its required peer dependency
    `@auth/core`, pinned exactly to **`0.41.1`** as the docs instruct
    (`npm install @convex-dev/auth @auth/core@0.41.1`). Peer requires
    `convex ^1.17.0`; latest published `convex` is **1.42.1**.
  - Scaffolding is normally run via `npx @convex-dev/auth` (an
    official CLI codemod that writes the files below), not hand-typed
    from scratch.
  - `convex/auth.config.ts`:
    ```ts
    export default {
      providers: [{ domain: process.env.CONVEX_SITE_URL, applicationID: "convex" }],
    };
    ```
  - `convex/auth.ts`:
    ```ts
    import { convexAuth } from "@convex-dev/auth/server";
    import { Password } from "@convex-dev/auth/providers/Password"; // non-obvious deep import path
    export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
      providers: [Password],
    });
    ```
  - `convex/http.ts` (required, easy to omit):
    ```ts
    import { httpRouter } from "convex/server";
    import { auth } from "./auth";
    const http = httpRouter();
    auth.addHttpRoutes(http);
    export default http;
    ```
  - Also required: `npx convex env set SITE_URL http://localhost:5173`
    (and the deployed URL in production), JWT key generation
    (`JWT_PRIVATE_KEY`/`JWKS` env vars, produced by the CLI codemod),
    and `tsconfig.json` set to `moduleResolution: "Bundler"` +
    `skipLibCheck: true`.
  - `convex/schema.ts` — this superseded this feature's original
    `users` table design; [data-model.md](./data-model.md) now reflects
    the corrected shape below. Convex
    Auth ships its own `authTables` (from `@convex-dev/auth/server`)
    which already includes a `users` table. App-specific profile
    fields (display name, avatar) must be added by **redefining that
    same `users` table inline**, not by adding a second linked table
    with an `authId` field:
    ```ts
    import { authTables } from "@convex-dev/auth/server";
    const schema = defineSchema({
      ...authTables,
      users: defineTable({
        name: v.optional(v.string()),      // display name
        image: v.optional(v.string()),      // avatar
        email: v.optional(v.string()),
        emailVerificationTime: v.optional(v.number()),
      }).index("email", ["email"]),
    });
    ```
    Fields can only be made required if every auth method populates
    them at sign-up. **Resolved**: data-model.md's `users` table has
    been updated to match this — it no longer has a separate `authId`
    field; the Convex Auth `users` table *is* the app's `users` table,
    referenced everywhere else in this plan as `Id<"users">`, with
    `name`/`image` as its profile fields.
  - React side: wrap the app root with `ConvexAuthProvider` (from
    `@convex-dev/auth/react`), not a plain `ConvexProvider`. Use the
    `useAuthActions` hook; sign-up vs. sign-in is distinguished purely
    by a `flow` field in the submitted form data
    (`"signUp" | "signIn"`), not separate API calls:
    ```ts
    const { signIn } = useAuthActions();
    const formData = new FormData(e.currentTarget); // includes email, password, flow
    void signIn("password", formData); // provider key is lowercase "password"
    ```
  - Getting the caller's identity in a Convex function: prefer
    `getAuthUserId(ctx)` from `@convex-dev/auth/server` (returns a
    typed `Id<"users"> | null`) over calling
    `ctx.auth.getUserIdentity()` directly — the helper is what current
    docs recommend and is what `convex/lib/authz.ts`'s
    `requireUser`-style helper should call internally.
  - Sources: https://docs.convex.dev/auth/convex-auth ·
    https://labs.convex.dev/auth ·
    https://labs.convex.dev/auth/setup ·
    https://labs.convex.dev/auth/setup/manual ·
    https://labs.convex.dev/auth/setup/schema ·
    https://labs.convex.dev/auth/config/passwords ·
    https://labs.convex.dev/auth/api_reference/server ·
    https://registry.npmjs.org/@convex-dev/auth/latest ·
    https://registry.npmjs.org/convex/latest ·
    https://github.com/get-convex/convex-auth

## 3. Real-time messaging with infinite scroll

- **Decision**: `messages.list` is a Convex paginated query
  (`usePaginatedQuery`) ordered newest-first via the
  `by_channel_and_time` index, loading older pages as the user scrolls
  up. New messages arrive via the same reactive query's live head
  page — no separate "new message" polling.
- **Rationale**: Satisfies FR-019 (newest-first, infinite scroll) and
  Real-Time Correctness (Principle II) with one mechanism instead of
  two (a reactive feed plus a separate pagination fetch).
- **Alternatives considered**: Cursor-based manual `fetch` pagination
  outside Convex's reactive system (rejected — would require manually
  re-merging live updates into a separately-fetched page, adding
  complexity and risking staleness bugs).
- **Verified exact versions & signatures (2026-07-14)**: `convex`
  package latest published version is **1.42.1**; `convex/react`'s
  `useQuery`, `useMutation`, and `usePaginatedQuery` classic signatures
  (as assumed above) are current and stable:
  - `useQuery(api.module.fn, args)` → `undefined` while loading, then
    the result; re-subscribes on arg change.
  - `useMutation(api.module.fn)` → returns `(args) => Promise<Result>`.
  - `usePaginatedQuery(api.module.fn, args, { initialNumItems })` →
    `{ results, status, loadMore, isLoading }`, where `status` is one
    of `"LoadingFirstPage" | "CanLoadMore" | "LoadingMore" | "Exhausted"`.
  - Server-side handler uses `paginationOptsValidator` from
    `convex/server` and returns `ctx.db.query(...).withIndex(...).order("desc").paginate(args.paginationOpts)`,
    whose `{ page, isDone, continueCursor }` shape is exactly what
    `usePaginatedQuery` expects.
  - `ConvexReactClient` is constructed with a single deployment URL
    string, read from Vite's `import.meta.env.VITE_CONVEX_URL` (the
    env var name `npx convex dev` auto-populates) — confirmed
    unchanged.
  - **Flag — do not use**: v1.35.0+/v1.38.0+ introduced
    `useQuery_experimental` / `usePaginatedQuery_experimental` with a
    different object-based args API and a non-throwing
    `{ status, data, error }` return shape. These are experimental,
    not the stable default, and must not be used for this feature —
    the classic hooks above remain correct.
  - Also available (not required for this feature): optimistic-update
    helpers for paginated queries (`insertAtTop`,
    `insertAtBottomIfLoaded`, `insertAtPosition`, added in v1.24.0) —
    worth considering later for snappier optimistic message sends, but
    out of scope for the initial implementation.
  - Sources: https://docs.convex.dev/client/react ·
    https://docs.convex.dev/database/pagination ·
    https://docs.convex.dev/api/modules/react ·
    https://docs.convex.dev/quickstart/react ·
    https://registry.npmjs.org/convex/latest

## 4. Typing indicators & presence via heartbeat

- **Decision**: `presence` and `typingIndicators` tables store a
  `lastActiveAt`/`lastTypingAt` timestamp per user (+ per-channel for
  typing). Clients call a heartbeat mutation every ~10s (presence) or
  on each keystroke, debounced (typing). Readers treat a row as
  "stale" (offline / not typing) once its timestamp is older than a
  fixed threshold (30s for presence, 5s for typing) — evaluated at
  read time in the query, not by a background cleanup job.
- **Rationale**: Keeps the mechanism simple (Simplicity First) — no
  cron/scheduled cleanup function is required, since staleness is a
  pure function of "now minus timestamp" computed wherever the data is
  read. The heartbeat is a write-side liveness signal; every read path
  remains a reactive `useQuery` subscription (Principle II — see
  Constitution Check).
- **Alternatives considered**: A scheduled Convex cron job to delete
  stale rows (rejected — adds a moving part not needed since
  staleness can be computed inline); WebSocket-level presence
  (rejected — Convex doesn't expose raw sockets to application code;
  the table+heartbeat pattern is the documented Convex approach).

## 5. Full-mesh WebRTC signaling over a Convex table

- **Decision**: A `signals` table holds rows shaped
  `{ callId, fromUserId, toUserId, kind: "offer"|"answer"|"ice-candidate", payload, createdAt }`.
  Each client subscribes (via `useQuery`) to signals addressed to it
  for the active call, and writes outgoing offers/answers/ICE
  candidates as new rows via a mutation. For an N-participant call,
  each pair of participants exchanges one offer/answer plus their ICE
  candidates — full mesh means every participant maintains N-1 peer
  connections (up to 3, at the 4-participant cap).
- **Rationale**: Matches the plan's explicit instruction to replace a
  Socket.io signaling server with Convex's reactive table + query
  mechanism; keeps signaling reactive (Principle II) rather than
  polled.
- **Alternatives considered**: An SFU/mesh-hybrid or third-party
  signaling service (rejected — out of scope per plan, adds
  infrastructure a 4-participant cap doesn't need); a single shared
  "call state" document instead of per-signal rows (rejected — would
  require complex merge logic for concurrent writers; discrete rows
  let Convex's own ordering/subscription model handle delivery).
- **Cleanup**: Signal rows are deleted once consumed (via a mutation
  called after a client applies the SDP/ICE payload) to keep the
  table small; this is a direct effect of message consumption, not a
  background job.
- **Verified nuance (2026-07-14)**: for full-mesh perfect negotiation
  (see §7 below), the polite/impolite role must be assigned **per
  pairwise connection**, not once globally per client — e.g. derive it
  deterministically per pair by comparing the two participants' user
  IDs (lower ID = polite), so each of a participant's up-to-3
  simultaneous peer connections can independently resolve offer
  collisions.

## 6. STUN-only NAT traversal limitation

- **Decision**: Configure `RTCPeerConnection` with only
  `stun:stun.l.google.com:19302`. No TURN server is provisioned in v1.
- **Rationale**: Explicit plan instruction; documented tradeoff.
- **Implication to document for users/testers**: Participants behind
  symmetric NAT or restrictive firewalls (common on some corporate/
  campus networks) may fail to establish a direct peer connection.
  This is a known v1 limitation, not a bug — SC-007's "≥95% success"
  target assumes typical home/residential network conditions.
- **Verified (2026-07-14)**: MDN documents that STUN alone cannot
  traverse symmetric NAT, and industry data cited alongside its
  `RTCConfiguration`/`iceServers` guidance puts real-world TURN-fallback
  need at roughly **8-20% of WebRTC calls**. For this feature's 4-person
  full mesh (6 simultaneous pairwise connections), that risk compounds
  per-pair — expect occasional partial-mesh failures (one pair can't
  connect while the other five can) rather than a single all-or-nothing
  failure mode; SC-007's 95% target and this plan's "document but don't
  solve" stance on TURN are consistent with that shape of risk, not
  invalidated by it. Source:
  https://developer.mozilla.org/en-US/docs/Web/API/RTCConfiguration

## 7. WebRTC perfect negotiation & connection recovery (verified 2026-07-14)

- **Decision**: Implement the standard "perfect negotiation" pattern
  for each pairwise `RTCPeerConnection` in the mesh, and trigger ICE
  restart on connection failure, per current MDN guidance.
- **Perfect negotiation** — confirmed still the current recommended
  pattern (MDN, mirrored in the W3C/webrtc samples repo; unchanged
  since it shipped in 2020, no deprecation found):
  - On `pc.onnegotiationneeded`: set `makingOffer = true`, call
    `await pc.setLocalDescription()` with **no arguments** (it
    auto-creates an offer or answer as appropriate), send the result
    through the `signals` table, then clear `makingOffer` in a
    `finally` block.
  - On an incoming signaling message, detect a collision using three
    flags together — `makingOffer`, `ignoreOffer`, and
    `isSettingRemoteAnswerPending`:
    ```js
    const readyForOffer = !makingOffer &&
      (pc.signalingState === "stable" || isSettingRemoteAnswerPending);
    const offerCollision = description.type === "offer" && !readyForOffer;
    ignoreOffer = !polite && offerCollision;
    if (ignoreOffer) return;
    ```
  - **Common mistake to avoid**: checking only
    `signalingState === "stable"` and skipping `makingOffer`/
    `isSettingRemoteAnswerPending` reintroduces the exact glare/race
    condition this pattern exists to fix.
  - `polite`/`impolite` role is assigned per pair (see §5 note above),
    not globally per client.
- **ICE restart** — `RTCPeerConnection.restartIce()` is the current
  preferred API (Baseline widely available since April 2021); MDN's own
  `createOffer()` reference explicitly recommends it over the older
  `createOffer({ iceRestart: true })` option, which still works but is
  now legacy:
    ```js
    pc.addEventListener("iceconnectionstatechange", () => {
      if (pc.iceConnectionState === "failed") pc.restartIce();
    });
    ```
  - Trigger on `"failed"`, not `"disconnected"` — a `"disconnected"`
    state can self-recover, so restarting there is premature.
- **`connectionState` vs `iceConnectionState`**: use the aggregate
  `connectionState`/`connectionstatechange` for general "connection is
  down, show reconnect UI" logic (this reached cross-browser Baseline
  availability only in May 2023 — Safari was the historical laggard,
  which is why older tutorials default to `iceConnectionState`), but
  keep the `restartIce()` trigger keyed specifically off
  `iceConnectionState === "failed"` as shown above — the two properties
  are complementary, not redundant.
- **Relationship to FR-034/SC-010 (10s reconnect grace period)**: the
  grace period in data-model.md's `callParticipants.lastSeenAt` is an
  *application-level* liveness signal (did the tab/heartbeat stop
  responding), independent of `RTCPeerConnection`'s own connection
  state; a peer connection can attempt `restartIce()` while the
  participant is still within their 10-second grace window, and if the
  restart succeeds before the window elapses the participant is never
  shown as disconnected.
- **Sources**: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Perfect_negotiation ·
  https://webrtc.github.io/samples/src/content/peerconnection/perfect-negotiation/ ·
  https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/restartIce ·
  https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/createOffer ·
  https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/connectionState ·
  https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/iceConnectionState

## 8. Frontend structure, routing, and styling

- **Decision**: React Router v6 with a route per major surface
  (login/signup, server shell, channel view, voice channel view, DM
  thread, invite-landing). Tailwind CSS utility classes only, dark
  theme via Tailwind's `dark` design tokens applied globally (no
  light-mode toggle required by the spec). No component library —
  small presentational components per the plan.
- **Rationale**: Matches plan instruction; keeps the dependency list
  minimal (Simplicity First).
- **Alternatives considered**: A UI kit (e.g. Radix, Chakra) —
  explicitly excluded by the plan.

## 9. Testing strategy for Testable Seams (Constitution VI)

- **Decision**: Three layers — (a) Vitest unit tests for
  framework-agnostic logic (`src/lib/webrtc/*`, `convex/lib/authz.ts`)
  using a mocked `RTCPeerConnection`; (b) `convex-test`-based smoke
  tests that call real Convex mutations/queries against a simulated
  backend for the send-message and join-call flows named in the
  constitution; (c) one React Testing Library smoke test exercising
  the message-composer send path through real component code.
- **Rationale**: `convex-test` lets business logic (authorization,
  data writes) be exercised without a running Convex deployment or a
  browser; the mocked-RTCPeerConnection unit tests validate signaling/
  connection-setup logic without requiring real camera/microphone
  hardware, which headless CI cannot provide. This satisfies the
  constitution's requirement for at least one smoke test on both
  named critical flows while keeping the seam (logic vs. UI vs.
  browser API) testable in isolation.
- **Alternatives considered**: End-to-end browser automation with
  real media devices (e.g. Playwright + fake media flags) — deferred
  as a possible future addition, not required to satisfy the
  constitution's minimum bar, and adds CI complexity disproportionate
  to a student project's scope.

## 10. Peer connection reconciliation (client-side, added 2026-07-14)

This is the algorithmic core of the full-mesh call feature — the piece
that decides, for a given client, which remote participants it needs an
`RTCPeerConnection` for right now, and it was previously only implied
by one sentence in contracts/calls-signaling.md ("one per remote
participant, full mesh"). Spelled out explicitly here.

- **Decision**: `useCall.ts` holds a `Map<Id<"users">, RTCPeerConnection>`
  (the "peer registry") for the active call, keyed by remote user ID.
  Every time the reactive `callParticipants.listForCall(callId)` result
  changes, run this diff:
  1. Compute the current **connected set**: rows from the query result
     where `connected === true` (per contracts/calls-signaling.md's
     definition), **excluding the caller's own `userId`**.
  2. For every `userId` in the connected set that is **not** already a
     key in the peer registry: create a new `RTCPeerConnection`
     (`src/lib/webrtc/peerConnection.ts`) configured with
     `iceServers: [{ urls: "stun:stun.l.google.com:19302" }]`; attach
     the local `MediaStream`'s tracks; determine this pair's polite/
     impolite role by comparing the two user IDs (lower ID = polite,
     research.md §5); wire `onnegotiationneeded`, `onicecandidate`,
     `ontrack`, and `oniceconnectionstatechange`/`onconnectionstatechange`
     handlers (all closed over that remote `userId`, so signaling calls
     — `signals.send`, `restartIce()` — target the right peer); add it
     to the registry.
  3. For every key in the peer registry that is **no longer** in the
     connected set (the participant left, was removed, or went stale
     past the grace period): call `.close()` on that `RTCPeerConnection`,
     remove its rendered video tile, and delete it from the registry.
  4. Do nothing for `userId`s present in both the connected set and the
     registry already — this is what makes the diff idempotent across
     repeated reactive updates that don't actually add/remove anyone
     (e.g. a `micOn`/`speaking` change alone).
- **Rationale**: This is a plain reconciliation/diffing algorithm
  (comparable to a virtual-DOM diff, applied to peer connections instead
  of DOM nodes) driven entirely by the same reactive query already used
  for the roster UI — no separate "participant joined/left" event
  channel is needed, keeping with Real-Time Correctness (Principle II).
  Explicitly excluding self (step 1) and no-oping on unchanged entries
  (step 4) are the two easiest details to get wrong when implementing
  this from a one-line description, which is why this section exists.
- **Where it lives**: `src/hooks/useCall.ts` owns the registry and runs
  the diff in a `useEffect` keyed on the sorted list of connected user
  IDs (not the whole query result object, to avoid re-diffing on
  unrelated field changes per point 4 above); `src/lib/webrtc/
  peerConnection.ts` and `src/lib/webrtc/signaling.ts` (§5, §7) remain
  the framework-agnostic modules the hook calls into, so the diff logic
  itself is unit-testable (research.md §9) by feeding it fake
  `listForCall` results and asserting which peer connections were
  created/closed, without a real browser or media devices.
- **Alternatives considered**: Recomputing the full mesh from scratch on
  every update (closing and recreating every `RTCPeerConnection`
  whenever anyone joins/leaves) — rejected, since it would drop and
  renegotiate already-working connections between unrelated pairs every
  time a third/fourth participant joins or leaves, causing visible
  audio/video hiccups for everyone, not just the participant who
  actually changed.
