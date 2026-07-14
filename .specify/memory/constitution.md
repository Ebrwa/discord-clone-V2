<!--
Sync Impact Report
==================
Version change: [TEMPLATE, unratified] → 1.0.0
Rationale: Initial ratification. This is the first time concrete principles
replace the template placeholders, so it is treated as a MINOR->MAJOR seed
(1.0.0) rather than an incremental bump.

Modified principles: N/A (initial adoption)

Added sections:
- Core Principles I–VI (Simplicity First, Real-Time Correctness, Type Safety
  End-to-End, Security Basics, Incremental Delivery, Testable Seams)
- Technology Constraints
- Development Workflow
- Governance

Removed sections: N/A (template placeholders only)

Templates requiring updates:
- ✅ .specify/templates/plan-template.md — Constitution Check section is
  generic and reads this file at plan time; no edits required.
- ✅ .specify/templates/spec-template.md — no constitution-specific
  references to reconcile.
- ✅ .specify/templates/tasks-template.md — task categorization (setup,
  foundational, per-story, polish) already accommodates security,
  type-safety, and smoke-test tasks introduced by these principles.
- ✅ .claude/skills/speckit-*/SKILL.md — no agent-specific or outdated
  naming found; commands read the constitution dynamically.

Follow-up TODOs:
- TODO(RATIFICATION_DATE): Original adoption date assumed to be the date
  this constitution was first authored (2026-07-14). Confirm with the
  project owner if an earlier date should be recorded.
-->

# Discord Clone Constitution
<!-- A student-built real-time chat and video application. -->

## Core Principles

### I. Simplicity First
Prefer the smallest solution that satisfies the current spec. Do not
introduce speculative abstractions, extra layers of indirection, or
libraries that are not already named in the feature's plan.md. If a plan
needs a new dependency, the plan MUST be updated and justified before the
dependency is added — code changes cannot introduce it first.
**Rationale**: As a student project, the biggest risk is complexity that
outpaces the team's ability to maintain it. Every unplanned abstraction or
dependency is a maintenance cost paid by people who did not choose it.

### II. Real-Time Correctness
The UI MUST reflect server state through reactive subscriptions (e.g.
live queries, websockets, or an equivalent push-based mechanism). Manual
polling, page refreshes, or "refetch on click" patterns to obtain current
state are prohibited for any data the server can push. If a reactive path
does not yet exist for a piece of state, build it — do not substitute
polling as a stopgap.
**Rationale**: This is a real-time chat and video app; stale or
manually-refreshed state defeats the product's core value proposition.

### III. Type Safety End-to-End
TypeScript strict mode is mandatory across the entire codebase — no file
or package may opt out. All database access MUST go through typed schema
definitions (typed query/mutation functions or an ORM with generated
types); raw, untyped queries against the database are prohibited.
**Rationale**: End-to-end types catch schema drift and integration bugs
at compile time, which matters most on a team without a large QA surface.

### IV. Security Basics (NON-NEGOTIABLE)
Every backend function (query, mutation, action, or API route) MUST
validate that the caller is authenticated and is authorized for the
specific resource it touches, before performing any read or write. There
is no "trusted client" exception: authorization checks live on the
server, never only in the UI.
**Rationale**: Chat and video features expose other users' messages,
presence, and media — the single highest-impact place for this project
to fail is a missing or client-only authorization check.

### V. Incremental Delivery
The application MUST build and run successfully after each user story is
completed. The main branch must never be left in a broken (non-building,
non-running) state. Work that would break the build lands on a branch
and merges only once the story it belongs to is complete and functional.
**Rationale**: Incremental, always-working milestones let the project be
demoed or handed off at any point and make regressions easy to bisect.

### VI. Testable Seams
Business logic MUST be separated from UI/presentation code so it can be
unit tested without rendering components. Critical flows — at minimum,
sending a message and joining a call — MUST have at least one smoke test
that exercises the real code path end-to-end.
**Rationale**: A hard separation between logic and presentation is what
makes testing possible at all for a small team; the two named flows are
the app's core value and must never regress silently.

## Technology Constraints

The technology stack (language, framework, database, and libraries) for
a given feature is fixed by that feature's plan.md and MUST NOT be
expanded during implementation without a corresponding plan update.
TypeScript strict mode (Principle III) and a reactive data layer
(Principle II) are load-bearing constraints on any stack choice made in
a plan — a proposed stack that cannot satisfy both is not compliant with
this constitution.

## Development Workflow

Every pull request into main MUST demonstrate: (1) the project still
builds and runs (Principle V), (2) any new backend function has a
visible auth/authorization check (Principle IV), and (3) new business
logic affecting the send-message or join-call flows includes or updates
their smoke test (Principle VI). Reviewers MUST reject merges that
violate a Core Principle unless the violation is recorded and justified
in that feature's plan.md Complexity Tracking section.

## Governance

This constitution supersedes all other project practices, templates, and
ad-hoc conventions. Amendments require: (1) a documented rationale for
the change, (2) an update to this file including a Sync Impact Report,
and (3) propagation of any resulting changes to the plan, spec, and
tasks templates in the same change. Versioning follows semantic
versioning: MAJOR for backward-incompatible principle removals or
redefinitions, MINOR for new principles or materially expanded guidance,
PATCH for clarifications and wording fixes. All PRs and reviews MUST
verify compliance with this constitution; any added complexity must be
justified in the relevant plan.md rather than silently accepted.

**Version**: 1.0.0 | **Ratified**: 2026-07-14 | **Last Amended**: 2026-07-14
