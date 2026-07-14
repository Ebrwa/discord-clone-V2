# Discord Clone

A real-time chat and video calling app modeled on Discord, built with
React + TypeScript (Vite), [Convex](https://convex.dev) for the reactive
backend and auth, and native WebRTC for voice/video.

See [`specs/001-realtime-chat-video/`](specs/001-realtime-chat-video/)
for the full specification, plan, and task breakdown.

## Features

- **Auth** — email/password sign-up and login (Convex Auth); display name
  and avatar per user; live online/offline presence.
- **Servers** — create a server, join via a shareable invite link, member
  sidebar with presence, owner-only rename / member removal / delete.
- **Channels** — a default `#general` text channel per server; owners
  create, rename, and delete text and voice channels.
- **Messaging** — real-time channel messages with edit/delete, an "edited"
  marker, typing indicators, and newest-first infinite scroll.
- **Direct messages** — 1:1 conversations with anyone you share a server
  with; same messaging behavior as channels; persist even if you later
  stop sharing a server.
- **Voice & video** — join a voice channel (or start a call from a DM) for
  a live call of up to 4 participants: toggle mic/camera, see who's
  speaking/muted, and see who's connected in the channel list.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 18, Vite, TypeScript (strict), React Router v6 |
| Styling | Tailwind CSS (dark theme, no component library) |
| Backend / DB | Convex (reactive queries, mutations, schema) |
| Auth | `@convex-dev/auth` (password provider) |
| Voice/video | Native `RTCPeerConnection`, full-mesh, STUN-only |
| Tests | Vitest, `convex-test`, React Testing Library |

## Prerequisites

- **Node.js 20+**
- A **Convex** deployment. The quickest path is Convex's local dev
  backend (used below); alternatively run `npx convex login` to use a
  cloud dev deployment.

## Setup

```bash
npm install
```

### 1. Provision Convex and configure auth

Start the Convex dev backend once — this provisions a deployment and
writes `VITE_CONVEX_URL` / `CONVEX_DEPLOYMENT` into `.env.local`
(never commit that file — it's git-ignored; see `.env.local.example`):

```bash
npx convex dev
```

Then run the Convex Auth setup once to generate the JWT signing keys and
set `SITE_URL` on the deployment (required before sign-up/login work):

```bash
npx @convex-dev/auth
```

### 2. Run the app

With `npx convex dev` running in one terminal (it watches and deploys
`convex/` functions), start the Vite dev server in another:

```bash
npm run dev
```

Open the printed URL (default <http://localhost:5173>). To exercise
multi-user features (servers, DMs, calls), open a second browser profile
or an incognito window and sign up as a second user.

> **Note on local/anonymous Convex:** if you don't have a Convex account,
> the backend can run fully locally in anonymous mode:
> `CONVEX_AGENT_MODE=anonymous npx convex dev`. Run
> `CONVEX_AGENT_MODE=anonymous npx @convex-dev/auth` for the auth setup in
> that mode.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server (frontend) |
| `npx convex dev` | Convex backend (watch + deploy functions) |
| `npm run build` | Type-check and produce a production build |
| `npm run lint` | ESLint over `src/` and `convex/` |
| `npm run test` | Full test suite (Vitest) |
| `npm run test:unit` | Unit tests (authz + WebRTC logic) |
| `npm run test:convex` | Convex smoke tests (send-message, join-call) |
| `npm run test:components` | Component smoke test (message composer) |

## Project structure

```text
convex/              # Backend: schema, auth, queries/mutations, lib helpers
  schema.ts          #   all tables + indexes (single source of truth)
  lib/               #   authz, call, message, typing helpers
src/
  routes/            # Pages (login, server, channel, voice, DM, home)
  components/         # layout, chat, calls, servers, settings
  hooks/              # presence heartbeat, typing, call orchestration
  lib/webrtc/         # framework-agnostic peer-connection + signaling
tests/               # unit / convex / components
specs/               # spec, plan, research, data model, contracts, tasks
```

## Known limitations (v1)

- **No TURN server.** Calls use Google's public STUN only, so peers on
  strict/symmetric NATs (some corporate/campus networks) may fail to
  connect. Full-mesh topology caps calls at 4 participants.
- Out of scope: message attachments, reactions, threads, roles beyond
  owner/member, screen sharing, native mobile apps, and message search.

## Testing notes

Automated coverage is the constitution-mandated smoke/unit set: the
send-message and join-call flows are exercised end-to-end against a
simulated Convex backend (`convex-test`), and the WebRTC negotiation /
reconciliation logic is unit-tested against a mocked `RTCPeerConnection`.
Real peer media and multi-client UI transitions are verified manually via
[`specs/001-realtime-chat-video/quickstart.md`](specs/001-realtime-chat-video/quickstart.md).
