# MVP System Boundaries (M1)

## Purpose

Define hard system boundaries that keep the MVP coherent and implementable.

This document is normative for M1 and complements:
- `docs/milestone-1/canonical-case-and-event-model.md`
- `docs/milestone-1/canonical-workflow-state-model.json`

## Domain Constraints (First-Class)

1. Workflow identity
- One tender maps to exactly one canonical case/workflow.
- No case split/merge and no parent-child workflow trees in M1.

2. Workflow behavior
- Only declared transitions are valid.
- Terminal states are immutable in normal operations.

3. Cross-channel convergence
- Web and chat are two interfaces over the same workflow object and transition rules.
- State parity is measured at committed-read time from canonical storage.

4. Integration discipline
- External tools may supply evidence, suggested field values, or transition requests.
- External tools may not define workflow truth, bypass guards, or write canonical state directly.

## System Boundary Map

Inside M1 boundary (authoritative):
- Transition command handling and guard validation (server-side).
- Canonical case state persistence.
- Immutable audit event persistence.
- Read/query surfaces for web and chat backed by canonical storage.
- Idempotency receipts, provenance records, and disposable read models derived from canonical tables.

Outside M1 boundary (non-authoritative or out-of-scope):
- Custom workflow graphs per customer.
- Multi-tender composition/portfolio orchestration.
- External ingestion systems that redefine workflow semantics.
- Any second system of record for workflow state.
- Browser-local mutation queues that can commit canonical state without server acceptance.
- Chat transcripts, scraper payloads, and uploaded files as workflow authority without canonical persistence.

## Approved Runtime Shape

M1 stays inside one TypeScript + Next.js application with clear runtime responsibilities:

1. Browser and chat UI boundary
- Responsibility: collect user input, render canonical state, display guard failures, and submit commands.
- Explicitly not allowed: deriving authoritative workflow state, making permission decisions, or persisting canonical transitions locally.

2. Next.js server boundary
- Responsibility: pages, route handlers, and server actions authenticate callers, validate payload shape, and call domain services.
- Explicitly not allowed: duplicating workflow rules in multiple endpoints or allowing direct client access to Prisma/PostgreSQL.

3. Domain service boundary
- Responsibility: own transition guards, idempotency handling, workflow semantics, and the transaction contract for case + audit writes.
- Explicitly not allowed: UI formatting concerns, channel-specific branching that changes workflow meaning, or external side effects that can commit without the canonical write succeeding.

4. Prisma/PostgreSQL boundary
- Responsibility: canonical persistence for `Case`, audit events, provenance, artifacts, and command receipts.
- Explicitly not allowed: hidden write paths that bypass Prisma or a second persistence layer that can disagree with the canonical workflow tables.

5. Integration adapter boundary
- Responsibility: translate chat, scraping, file upload, and notification systems into explicit commands or attachments.
- Explicitly not allowed: direct mutation of canonical workflow state or silent semantic remapping of workflow events.

## Protected Invariants

1. Single source of truth
- PostgreSQL/Prisma is the canonical workflow data surface.
- No alternate workflow authority is allowed in cache, client state, chat memory, or external SaaS.

2. Durable sync logic
- Transitions execute server-side only.
- Each accepted transition is atomic: validate -> mutate state -> append audit event.
- Retries are idempotent for transition commands.

3. Approved architecture compatibility
- Implementation remains within approved stack constraints:
  - TypeScript
  - Next.js app and server execution surfaces
  - PostgreSQL + Prisma for canonical workflow persistence
- Server Components remain the default read surface unless interactivity requires a Client Component boundary.
- Route handlers and server actions may accept commands, but all workflow mutation paths must converge on the same domain service and Prisma transaction rules.
- Architectural changes must preserve one canonical workflow authority.

## Contract Boundaries

1. `Identity Contract`
- Producer: intake/create-case flow.
- Consumer: transition engine and query APIs.
- Contract: duplicate tender identity returns existing `caseId`; no second canonical case row is created for the same tender identity.
- QA validation: duplicate create attempts do not create new case rows.

2. `Transition Command Contract`
- Producer: web/chat clients.
- Consumer: server transition endpoint/service.
- Contract: command includes `caseId`, intended transition, actor context, idempotency key, required payload fields.
- QA validation: malformed commands fail with no state mutation.

3. `Transition Execution Contract`
- Producer: transition service.
- Consumer: canonical case + audit tables.
- Contract: guard check and write path are transactional; success writes one state mutation and one audit event.
- QA validation: forced failure between writes rolls back both writes.

4. `Sync Visibility Contract`
- Producer: canonical DB commit.
- Consumer: web/chat reads.
- Contract: both channels read the same committed state for the same `caseId`.
- QA validation: transition in chat is visible in web on next read, and vice versa.

5. `Security Contract`
- Producer: authn/authz layer.
- Consumer: transition service.
- Contract: transition authorization is server-enforced; client is never trusted for permission decisions.
- QA validation: unauthorized actor cannot trigger state changes.

6. `Projection and Cache Contract`
- Producer: canonical case/event commit.
- Consumer: dashboards, worklists, timeline views, and any cache layer.
- Contract: projections are derived only from canonical tables and can be discarded/rebuilt without loss of workflow truth.
- QA validation: clearing cache or rebuilding a projection does not change canonical case state or audit history.

7. `Integration Adapter Contract`
- Producer: chat adapter, upload pipeline, scraper, or future notification adapter.
- Consumer: server command surface and artifact/provenance persistence.
- Contract: integrations submit explicit commands or evidence records; they never write workflow state directly or invent transitions outside the canonical graph.
- QA validation: disabling an adapter stops new inputs but does not corrupt existing cases or change committed workflow state.

## Workflow Handoffs (Implementation + QA)

1. Client -> Server
- Handoff: submit transition command with idempotency key and actor context.
- Pass criteria: payload schema and auth context valid.

2. Server API -> Domain transition service
- Handoff: resolved command intent and principal.
- Pass criteria: requested transition exists in canonical state graph.

3. Domain service -> Prisma transaction
- Handoff: validated transition + write intent.
- Pass criteria: state write and audit write commit atomically.

4. Commit -> Query/read surfaces
- Handoff: committed case version and status.
- Pass criteria: web/chat read parity for the same case.

5. External adapter -> Server command surface
- Handoff: normalized payload, actor/system context, and idempotency key or artifact metadata.
- Pass criteria: adapter input is translated into an explicit command or artifact write; no adapter writes workflow state directly.

6. Canonical tables -> Projections/caches
- Handoff: committed canonical rows used to build read models.
- Pass criteria: projections can lag briefly, but recomputing them from canonical tables reproduces the same user-visible state.

## Named Trade-Offs

1. Decision: single canonical Postgres/Prisma workflow store
- Easier: consistency, auditability, deterministic debugging, simpler QA.
- Harder: horizontal write scaling and cross-region active-active patterns.
- Reversibility: medium; sharding/read-replica options are incremental, second authority is not.

2. Decision: explicit state machine with guarded transitions
- Easier: domain correctness, policy enforcement, predictable behavior.
- Harder: ad hoc “quick changes” and customer-specific workflow exceptions.
- Reversibility: high for adding states/transitions intentionally; low for bypassing the model.

3. Decision: server-side transition authority only
- Easier: security control, audit integrity, sync correctness.
- Harder: client-side offline mutation features.
- Reversibility: medium; offline support can be layered later with queued commands, not direct DB writes.

4. Decision: thin read models and disposable caches
- Easier: fast UI reads without risking source-of-truth drift.
- Harder: maintaining projection freshness and invalidation.
- Reversibility: high; projections can be rebuilt from canonical tables.

5. Decision: keep workflow semantics in one Next.js domain layer before any service split
- Easier: shared guard logic, simpler testability, fewer sync bugs, and faster implementation inside the approved repo.
- Harder: less team-level isolation and fewer scaling knobs than a multi-service architecture.
- Reversibility: high; a later service extraction is possible once contracts and hotspots are proven, but premature splitting would create sync risk now.

## Allowed vs Escalation-Required Changes

Allowed without escalation (if invariants remain true):
- UI/UX changes with no workflow semantic change.
- Refactors that preserve contracts and transition/audit guarantees.
- Performance tuning that keeps PostgreSQL/Prisma canonical.

Escalate before implementation:
- Core workflow shape changes (identity model, state graph, terminal semantics).
- Sync semantic changes (consistency model, ordering, idempotency guarantees, commit model).
- Security boundary changes (trust boundary movement, auth model change, client direct canonical writes).
- Long-term architecture shifts (new system-of-record candidate, service split that changes workflow authority).

## Escalation Protocol

1. Pause implementation.
2. Log category: `workflow_shape`, `sync_semantics`, `security_boundary`, or `architecture_shift`.
3. Record rationale, alternatives, reversibility, and blast radius.
4. Request explicit approval from System 1 Program Director.
5. Resume only after written approval and updated boundary artifacts.

## Acceptance Checks

A change is boundary-compliant only if all checks pass:
1. One tender still maps to one canonical case.
2. Every successful transition still writes exactly one state mutation and one audit event atomically.
3. Web/chat still read the same committed state for the same case.
4. PostgreSQL/Prisma remains the sole canonical workflow authority.
5. No escalation category was crossed without explicit approval.
