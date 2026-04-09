# Milestone 1 Dual Intake Journey Specification

## Scope
Design web and chat intake as two interfaces over one canonical case workflow so operators experience one product, not channel silos.

## Workflow objective
- One tender always resolves to one canonical case record.
- Web and chat update the same workflow state machine.
- Channel handoff preserves state, evidence, and operator confidence.

## 1) Case start by channel
### Web start
- Operator starts from web intake form.
- System creates `caseId` in `intake_draft` as soon as tender identity capture begins.
- Initial canonical event: `case_created` with actor, channel, and timestamp.

### Chat start
- Operator or assistant starts via guided chat intake.
- System either returns the existing matching canonical case or creates one if none exists.
- Initial canonical event: `case_created` only when a new case is created.
- Returning an existing case from chat does not imply reopen semantics in M1; explicit channel switches use `case_channel_handoff` when the operator requests a handoff.

## 2) Minimum required intake fields
Required before transition from `intake_draft` to `intake_complete`:
- `tenderReference`
- `issuingAuthority`
- `publicationDate`
- `submissionDeadline`

Recommended but not blocking at intake:
- `sourceDocument` (file or scraper snapshot)
- `tenderNoticeUrl`

## 3) Upload and scraper fallback behavior
- Preferred evidence path: operator uploads tender source document.
- If upload is absent and chat supplies a notice URL, scraper fallback captures a source snapshot.
- Fallback evidence is tagged `scraper_fallback` and flagged for operator verification before downstream submission.
- All evidence attachments write to the same case-level evidence ledger.

## 4) Cross-channel continuation model
- Every case page/chat thread shows the same `caseId` and current workflow state.
- Channel switch never creates a new case and never forks state progression.
- Handoff action appends `case_channel_handoff` event with source channel and target channel.
- Transition controls evaluate canonical case data, not channel-local buffers.

## 5) Compliance-aware visibility and trust controls
- Required field status is visible in both channels with provenance (`web_form`, `chat_message`, `file_upload`, `scraper_fallback`).
- Transition guard visibility is explicit: blocked transitions explain missing requirements.
- Audit timeline is immutable and channel-attributed for every mutation event.
- Confidence warnings surface fallback evidence or missing identity data until resolved.

## 6) UX interaction contract for implementation
- Primary CTA per channel: capture/update intake details.
- Secondary CTA: handoff to other channel with current context.
- Shared workflow rail displays canonical state progression.
- Shared compliance panel displays required fields, provenance, and transition guard state.
- Shared audit panel displays latest events regardless of originating channel.

## 7) Escalation note
This introduces a major UX pattern shift from a static landing shell to a unified operations cockpit pattern (workflow rail + dual-channel controls + compliance ledger). Per agent instruction, this change is escalated to Hermes for pattern-level review.
