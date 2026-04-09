# Canonical Case and Event Model (M1)

## Purpose

Define the canonical workflow data model for Milestone 1 in terms that are directly implementable with PostgreSQL + Prisma inside this repository.

This document is normative for:
- the shared case object for one tender workflow
- the immutable event ledger required for auditability and sync
- the attachment/provenance rules for upload and scraper inputs
- the command and transaction boundaries that web and chat must use

This document complements:
- `docs/milestone-1/canonical-workflow-state-model.json`
- `docs/milestone-1/dual-intake-journey-spec.md`
- `docs/milestone-1/mvp-system-boundaries.md`

## Domain Constraints Before Technology

1. One tender is one workflow unit.
- M1 does not support case merge, case split, portfolio containers, or parent-child workflow trees.

2. Web and chat are channels, not authorities.
- They can capture data and request transitions.
- They cannot become independent workflow stores.

3. Evidence belongs to the case.
- Uploads and scraper snapshots attach to the same case-level evidence ledger.
- Provenance must remain visible for every required intake field.

4. Auditability is mandatory, but M1 is not event-sourced.
- Current workflow state must be queryable directly from the canonical case row.
- Events exist to explain and audit mutations, not to rebuild the product from scratch.

5. Reversibility matters more than theoretical purity.
- Prefer a schema that can evolve inside one Next.js + Prisma application over a distributed design that looks elegant on paper but slows implementation and QA.

## Boundary Decisions

### Inside the canonical workflow boundary

- PostgreSQL tables managed through Prisma
- server-side create/update/transition commands
- immutable case event ledger
- case-owned attachment and provenance records
- web/chat read APIs backed by committed canonical data

### Outside the canonical workflow boundary

- browser state as workflow authority
- chat memory as workflow authority
- scraper output as workflow authority
- external event buses or SaaS tools as workflow authority
- per-customer workflow variants or schema-defined custom fields

## Canonical Aggregate

The canonical aggregate for M1 is `Case`.

`Case` is the mutable workflow container for one tender. Everything else hangs off it:
- `CaseFieldProvenance` explains where current case values came from
- `CaseArtifact` stores uploaded or scraped evidence attached to the case
- `CaseEvent` records immutable mutation history
- `WorkflowCommandReceipt` makes retries safe

M1 intentionally does **not** create a separate canonical `Tender` aggregate. One tender maps to one case, so splitting that identity into two first-class workflow objects would add coupling without solving an M1 problem.

## Canonical Case Object

### Required identifiers

- `id`
  Stable UUID used as the internal primary key.
- `caseNumber`
  Human-readable identifier such as `CASE-2026-0042`.
- `tenderIdentityKey`
  Normalized, unique identity fingerprint derived from `tenderReference`, `issuingAuthority`, and `publicationDate`.

### Required business fields

- `tenderReference`
- `issuingAuthority`
- `publicationDate`
- `submissionDeadline`
- `workflowState`
- `version`
- `workflowStateChangedAt`
- `createdAt`
- `updatedAt`

### State-conditional workflow fields

- `qualificationAuthorityId`

`qualificationAuthorityId` is nullable during intake, but it becomes mandatory before the case can enter `qualification_review`. M1 keeps this as a direct field on `Case` instead of introducing a separate assignment aggregate.

### Optional M1 metadata

- `tenderNoticeUrl`
- `closedAt`
- `lastInteractionChannel`

`lastInteractionChannel` is metadata only. It helps the UI resume context, but it is not used to decide permissions, workflow state, or ownership. That keeps channel state from becoming a second source of truth.

## Prisma-Oriented Schema Surface

The schema below is the intended persistence contract. Naming can change during implementation, but the boundaries and responsibilities should not.

```prisma
enum WorkflowState {
  intake_draft
  intake_complete
  qualification_review
  bid_decision_pending
  response_preparation
  submission_ready
  submitted
  closed_won
  closed_lost
  closed_no_bid
  closed_cancelled
}

enum Channel {
  web
  chat
  system
}

enum CaseFieldName {
  tenderReference
  issuingAuthority
  publicationDate
  submissionDeadline
  tenderNoticeUrl
  sourceDocument
}

enum ProvenanceKind {
  web_form
  chat_message
  file_upload
  scraper_fallback
  system_generated
}

enum ArtifactRole {
  source_document
  notice_snapshot
  response_attachment
  submission_evidence
  outcome_evidence
}

enum VerificationStatus {
  pending
  verified
  rejected
}

enum EventType {
  case_created
  case_intake_data_saved
  case_artifact_attached
  case_artifact_verified
  case_channel_handoff
  case_intake_submitted
  case_qualification_started
  case_qualification_completed
  case_bid_decision_go
  case_bid_decision_no_bid
  case_submission_ready
  case_submitted
  case_closed_won
  case_closed_lost
  case_closed_cancelled
}

enum CommandType {
  create_or_open_case
  save_intake_data
  attach_artifact
  verify_artifact
  handoff_channel
  transition_case
}

enum CommandStatus {
  accepted
  rejected
}

model Case {
  id                     String                @id @default(uuid())
  caseNumber             String                @unique
  tenderIdentityKey      String                @unique
  tenderReference        String
  issuingAuthority       String
  publicationDate        DateTime              @db.Date
  submissionDeadline     DateTime
  tenderNoticeUrl        String?
  qualificationAuthorityId String?
  workflowState          WorkflowState
  version                Int                   @default(0)
  workflowStateChangedAt DateTime
  lastInteractionChannel Channel?
  closedAt               DateTime?
  createdAt              DateTime              @default(now())
  updatedAt              DateTime              @updatedAt

  fieldProvenance        CaseFieldProvenance[]
  artifacts              CaseArtifact[]
  events                 CaseEvent[]
  commandReceipts        WorkflowCommandReceipt[]

  @@index([workflowState])
}

model CaseFieldProvenance {
  id             String             @id @default(uuid())
  caseId         String
  fieldName      CaseFieldName
  provenanceKind ProvenanceKind
  sourceChannel  Channel?
  sourceEventId  String?
  artifactId     String?
  isVerified     Boolean            @default(false)
  updatedAt      DateTime

  case           Case               @relation(fields: [caseId], references: [id], onDelete: Cascade)

  @@unique([caseId, fieldName])
}

model CaseArtifact {
  id                 String             @id @default(uuid())
  caseId             String
  role               ArtifactRole
  provenanceKind     ProvenanceKind
  verificationStatus VerificationStatus @default(pending)
  storageKey         String
  originalFileName   String?
  contentType        String?
  checksum           String?
  attachedAt         DateTime
  verifiedAt         DateTime?
  metadata           Json?

  case               Case               @relation(fields: [caseId], references: [id], onDelete: Cascade)

  @@index([caseId, role])
}

model CaseEvent {
  id            String      @id @default(uuid())
  caseId        String
  caseVersion   Int
  type          EventType
  occurredAt    DateTime
  actorId       String?
  originChannel Channel?
  fromState     WorkflowState?
  toState       WorkflowState?
  payload       Json

  case          Case        @relation(fields: [caseId], references: [id], onDelete: Cascade)

  @@unique([caseId, caseVersion])
  @@index([caseId, occurredAt])
}

model WorkflowCommandReceipt {
  id                   String        @id @default(uuid())
  commandKey           String        @unique
  caseId               String?
  commandType          CommandType
  status               CommandStatus
  actorId              String?
  requestHash          String
  resultingCaseVersion Int?
  resultingEventId     String?
  createdAt            DateTime      @default(now())

  case                 Case?         @relation(fields: [caseId], references: [id], onDelete: Cascade)

  @@index([caseId, createdAt])
}
```

## Why This Shape

### `Case` stores current truth directly

Decision:
- Current workflow state and current intake values live on `Case`.

Easier:
- fast reads
- simple transition guards
- straightforward QA assertions

Harder:
- historical reconstruction depends on event quality instead of pure replay

Trade-off:
- accepted for M1 because direct reads matter more than event-sourcing purity

### Provenance is a thin side table, not a generic field engine

Decision:
- `CaseFieldProvenance` tracks the source of the current value for a small, named set of M1 fields.

Easier:
- field-level trust visibility across web and chat
- explicit scraper fallback warnings
- no JSON parsing for common UI checks

Harder:
- adding a new tracked field requires a schema migration

Trade-off:
- accepted because M1 fields are known and stable enough to justify explicit schema

### Attachments are case-owned, not channel-owned

Decision:
- uploaded files and scraper snapshots attach to `CaseArtifact`.

Easier:
- handoff between channels
- shared compliance panel and evidence ledger
- no duplicate upload/scrape containers per channel

Harder:
- artifact access rules must be enforced centrally

Trade-off:
- accepted because it protects cross-channel continuity

### Idempotency is explicit

Decision:
- every mutating command writes a `WorkflowCommandReceipt`.

Easier:
- retry safety
- duplicate submission prevention
- deterministic recovery after network failures

Harder:
- one more transactional write per accepted or rejected command

Trade-off:
- accepted because durable sync is a protected invariant

### Early exits are modeled explicitly, not forced through fake progression

Decision:
- `closed_cancelled` is reachable from any non-terminal state once cancellation is verified.
- `closed_no_bid` is reachable from any pre-submission active state with an explicit reason and decision authority.

Easier:
- honest audit history when a tender is cancelled or abandoned early
- less operator pressure to fabricate qualification or response-prep steps
- simpler QA around real-world negative paths

Harder:
- some terminal cases will contain less structured upstream workflow history
- downstream reporting must distinguish early screening exits from late strategic no-bids

Trade-off:
- accepted because accurate terminal outcomes are more valuable than cosmetically uniform state histories

### Reopen is deferred instead of implied

Decision:
- M1 does not model terminal-state reopen behavior.
- `create_or_open_case` may return an existing case, but that is identity resolution, not a reopen mutation.

Easier:
- keeps terminal-state immutability intact
- avoids introducing exception paths that would blur workflow authority and audit semantics

Harder:
- administrative correction flows remain out of scope for M1

Trade-off:
- accepted because reopen semantics alter workflow shape and should only be introduced with explicit escalation

## Implementation Conventions Chosen for M1

These choices are intentionally simple and reversible. They remove ambiguity for Prisma implementation without creating new system boundaries.

### `tenderIdentityKey`

- Derive `tenderIdentityKey` from a deterministic normalization of `tenderReference`, `issuingAuthority`, and `publicationDate`.
- Recommended implementation contract: `sha256(normalize(tenderReference) + "|" + normalize(issuingAuthority) + "|" + publicationDateISO)`.
- The normalization function must live in one shared server-side utility so duplicate detection and create/open use the same logic.

### `caseNumber`

- Allocate `caseNumber` inside the create transaction.
- Recommended shape: year-scoped sequence such as `CASE-2026-0042`.
- Prefer a PostgreSQL sequence or counter table over application-side `MAX()` scans so concurrent create requests stay deterministic.

## Workflow-State Storage Approach

M1 uses a current-state-plus-event-ledger model:

1. Validate command against the canonical state graph.
2. Open one database transaction.
3. Update `Case` and any affected provenance/artifact rows.
4. Increment `Case.version`.
5. Insert exactly one `CaseEvent` representing the accepted mutation.
6. Insert or update `WorkflowCommandReceipt`.
7. Commit once.

Implications:
- `Case.workflowState` is the authoritative workflow position.
- `Case.version` is the authoritative ordering token for cross-channel sync.
- `CaseEvent.caseVersion` links each accepted mutation to the exact committed record version.
- Failed commands do not mutate `Case` and do not write canonical `CaseEvent` rows.

Rejected attempts may still be logged in application telemetry, but they are not treated as canonical workflow history in M1.

## Event Model

### Event rules

- `CaseEvent` is append-only.
- Exactly one canonical event is written for each accepted mutating command.
- Event payloads must be sufficient to explain what changed without re-reading client logs.
- Event names are domain-first, with `originChannel` carried as metadata.

### Required event payload contract

Every event includes:
- `caseId`
- `caseVersion`
- `type`
- `occurredAt`
- `actorId` when actor-initiated
- `originChannel` when initiated from web or chat

Transition events also include:
- `fromState`
- `toState`
- transition-specific payload required by `docs/milestone-1/canonical-workflow-state-model.json`

Data and evidence events include the changed fields or artifact references in `payload`.

### Canonical event families

- lifecycle: `case_created`
- data capture: `case_intake_data_saved`
- evidence: `case_artifact_attached`, `case_artifact_verified`
- continuity: `case_channel_handoff`
- workflow transitions:
  - `case_intake_submitted`
  - `case_qualification_started`
  - `case_qualification_completed`
  - `case_bid_decision_go`
  - `case_bid_decision_no_bid`
  - `case_submission_ready`
  - `case_submitted`
  - `case_closed_won`
  - `case_closed_lost`
  - `case_closed_cancelled`

`case_reopened` is intentionally excluded from M1. Returning an existing case from `create_or_open_case` does not append a canonical event unless the command also performs a real mutation such as a channel handoff or field update.

## Web and Chat Mapping

Web and chat must call the same command surface. Channel-specific UI behavior is allowed; channel-specific canonical write paths are not.

### Shared command contract

- `create_or_open_case`
  Creates the case if the tender identity is new, otherwise returns the existing canonical case without implying reopen semantics.
- `save_intake_data`
  Updates current case fields and matching provenance rows.
- `attach_artifact`
  Adds uploaded or scraped evidence to the case.
- `verify_artifact`
  Marks fallback evidence as operator-verified or rejected.
- `handoff_channel`
  Records the continuity event without changing workflow authority.
- `transition_case`
  Executes one declared workflow transition.

### Mapping rule

- The same `caseId` must be returned to both channels after identity resolution.
- The same `Case.version` must be visible to both channels after commit.
- Channels may hold ephemeral draft state locally, but only committed server writes change canonical workflow truth.
- Matching a terminal case returns that terminal case as-is. M1 does not reopen it automatically.

## Upload-Originated and Scraper-Originated Inputs

### Upload path

- Create `CaseArtifact` with `role=source_document` and `provenanceKind=file_upload`.
- Store the canonical file pointer in `storageKey`.
- Update `CaseFieldProvenance` for `sourceDocument` and any extracted required fields, including `submissionDeadline` when derived from the uploaded source.
- Emit `case_artifact_attached`.

### Scraper fallback path

- Create `CaseArtifact` with `role=notice_snapshot` and `provenanceKind=scraper_fallback`.
- Set `verificationStatus=pending`.
- Update field provenance for any values populated from the scraper, including `submissionDeadline` when available.
- Emit `case_artifact_attached`.

### Operator verification rule

- Scraper fallback can satisfy intake capture, but it cannot silently become trusted evidence.
- Any downstream guard that requires verified evidence must check `CaseArtifact.verificationStatus`.

This keeps the MVP practical without pretending scraped data is equivalent to verified operator input.

## Explicit Contracts for Implementation and QA

### `Case Identity Contract`

- Input: `tenderReference`, `issuingAuthority`, `publicationDate`
- Output: existing or new `caseId`
- Guarantee: no second case for the same `tenderIdentityKey`; existing active or terminal case is returned instead of reopened
- QA: repeated create/open requests return one canonical case

### `Canonical Mutation Contract`

- Input: `caseId`, `commandType`, payload, actor context, `commandKey`
- Output: committed `Case.version` and optional `CaseEvent.id`
- Guarantee: accepted commands are atomic and idempotent
- QA: retry with same `commandKey` does not create duplicate events

### `Cross-Channel Read Contract`

- Input: `caseId`
- Output: one canonical case view plus ordered event ledger
- Guarantee: web and chat read the same committed version
- QA: write in one channel is visible in the other on next fetch

### `Evidence Trust Contract`

- Input: artifact metadata and provenance source
- Output: verification status and provenance visibility
- Guarantee: scraper fallback remains distinguishable from verified uploads
- QA: fallback evidence surfaces a warning until verification happens

## Escalate Before Changing

Escalate to the System 1 Program Director before implementation if a proposal changes:
- the one-tender/one-case identity rule
- the canonical state graph or terminal-state behavior
- the rule that PostgreSQL/Prisma is the only workflow authority
- the atomic write model of `Case` + `CaseEvent`
- the trust boundary that keeps clients from writing canonical state directly
- the choice to keep `Case` as current truth instead of switching to full event sourcing or a separate workflow service

## Acceptance Summary

This model is acceptable for M1 only if all of the following remain true:

1. One tender still resolves to one canonical `Case`.
2. Web and chat still converge on the same committed `Case.version`.
3. Every accepted mutation still writes one immutable `CaseEvent`.
4. Upload and scraper evidence still attach to the same case-owned ledger.
5. PostgreSQL + Prisma still remains the canonical workflow data surface.
