import { requireAuth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { allowedTargets } from '@/lib/workflow-transitions'
import { TERMINAL_STATES } from '@/lib/workflow-transitions'
import DashboardShell from '@/components/DashboardShell'
import CaseTransitionPanel from '@/components/CaseTransitionPanel'
import CaseNotesPanel from '@/components/CaseNotesPanel'
import CaseAssignmentPanel from '@/components/CaseAssignmentPanel'
import CaseChecklistPanel from '@/components/CaseChecklistPanel'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { computeDeadlineUrgency, URGENCY_STYLES } from '@/lib/deadline-urgency'
import { evaluateBidDecisionGate } from '@/lib/bid-decision-gate'

const STATE_LABELS: Record<string, { label: string; cls: string }> = {
  intake_draft: { label: 'Intake Draft', cls: 'bg-gray-800 text-gray-400' },
  intake_complete: { label: 'Intake Complete', cls: 'bg-blue-950 text-blue-400 border border-blue-800/50' },
  qualification_review: { label: 'Qualification Review', cls: 'bg-amber-950 text-amber-400 border border-amber-800/50' },
  bid_decision_pending: { label: 'Bid Decision', cls: 'bg-purple-950 text-purple-400 border border-purple-800/50' },
  response_preparation: { label: 'Preparing Response', cls: 'bg-indigo-950 text-indigo-400 border border-indigo-800/50' },
  submission_ready: { label: 'Submission Ready', cls: 'bg-cyan-950 text-cyan-400 border border-cyan-800/50' },
  submitted: { label: 'Submitted', cls: 'bg-teal-950 text-teal-400 border border-teal-800/50' },
  closed_won: { label: 'Won', cls: 'bg-green-950 text-green-400 border border-green-800/50' },
  closed_lost: { label: 'Lost', cls: 'bg-red-950 text-red-400 border border-red-800/50' },
  closed_no_bid: { label: 'No Bid', cls: 'bg-gray-800 text-gray-500' },
  closed_cancelled: { label: 'Cancelled', cls: 'bg-red-950 text-red-300 border border-red-800/50' },
}

function WorkflowBadge({ state }: { state: string }) {
  const s = STATE_LABELS[state] ?? { label: state, cls: 'bg-gray-800 text-gray-400' }
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[0.68rem] font-mono font-medium ${s.cls}`}>
      {s.label}
    </span>
  )
}

function fmtDate(d: Date | string): string {
  try {
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return String(d)
  }
}

function fmtDateTime(d: Date | string): string {
  try {
    return new Date(d).toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    })
  } catch {
    return String(d)
  }
}

export default async function CaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireAuth()

  const { id } = await params

  const caseRecord = await prisma.case.findUnique({
    where: { id },
    include: {
      events: { orderBy: { occurredAt: 'asc' } },
      fieldProvenance: true,
      artifacts: { orderBy: { attachedAt: 'desc' } },
      notes: { orderBy: { createdAt: 'desc' } },
      checklistItems: { orderBy: { sortOrder: 'asc' } },
    },
  })

  if (!caseRecord) notFound()

  const targets = allowedTargets(caseRecord.workflowState)
  const isTerminal = TERMINAL_STATES.has(caseRecord.workflowState)
  const urgency = computeDeadlineUrgency(caseRecord.submissionDeadline, caseRecord.workflowState)
  const bidDecisionGate = evaluateBidDecisionGate({
    workflowState: caseRecord.workflowState,
    submissionDeadline: caseRecord.submissionDeadline,
    checklistItems: caseRecord.checklistItems.map((item) => ({
      id: item.id,
      title: item.title,
      completed: item.completed,
    })),
  })

  return (
    <DashboardShell title={caseRecord.caseNumber}>
      {/* Back link */}
      <div className="mb-4">
        <Link href="/cases" className="text-xs text-gray-500 hover:text-white transition-colors">
          ← Back to cases
        </Link>
      </div>

      {/* Deadline urgency banner */}
      {urgency && (urgency.level === 'overdue' || urgency.level === 'critical' || urgency.level === 'warning') && (
        <div className={`rounded-xl border px-4 py-3 mb-4 flex items-center gap-3 ${URGENCY_STYLES[urgency.level].cls}`}>
          <span className="text-lg font-bold">{URGENCY_STYLES[urgency.level].icon}</span>
          <div>
            <div className="text-sm font-semibold">
              {urgency.level === 'overdue' ? 'Submission deadline has passed' :
               urgency.level === 'critical' ? 'Submission deadline is imminent' :
               'Submission deadline approaching'}
            </div>
            <div className="text-xs opacity-80 mt-0.5">
              {urgency.label} — deadline {fmtDate(caseRecord.submissionDeadline)}
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Left column: identity + intake + transitions */}
        <div className="lg:col-span-2 space-y-4">
          {/* Case identity card */}
          <Section title="Case Identity">
            <div className="space-y-3">
              <Row label="Case Number" value={<span className="font-mono text-[var(--accent)]">{caseRecord.caseNumber}</span>} />
              <Row label="Tender Reference" value={<span className="text-white">{caseRecord.tenderReference}</span>} />
              <Row label="Issuing Authority" value={<span className="text-white">{caseRecord.issuingAuthority}</span>} />
              <Row label="State" value={<WorkflowBadge state={caseRecord.workflowState} />} />
              <Row label="Version" value={<span className="font-mono text-gray-400">{caseRecord.version}</span>} />
              <Row label="Assigned To" value={
                <CaseAssignmentPanel
                  caseId={caseRecord.id}
                  assignedTo={caseRecord.assignedTo}
                  isTerminal={isTerminal}
                />
              } />
              {caseRecord.lastInteractionChannel && (
                <Row label="Last Channel" value={<span className="text-gray-400">{caseRecord.lastInteractionChannel}</span>} />
              )}
            </div>
          </Section>

          {/* Intake payload */}
          <Section title="Intake Summary">
            <div className="space-y-3">
              <Row label="Publication Date" value={<span className="text-gray-300 font-mono text-xs">{fmtDate(caseRecord.publicationDate)}</span>} />
              <Row label="Submission Deadline" value={
                <span className="inline-flex items-center gap-2">
                  <span className={`font-mono text-xs ${
                    !urgency ? 'text-gray-500' :
                    urgency.level === 'overdue' || urgency.level === 'critical' ? 'text-red-400' :
                    urgency.level === 'warning' ? 'text-amber-400' :
                    'text-white'
                  }`}>
                    {fmtDate(caseRecord.submissionDeadline)}
                  </span>
                  {urgency && urgency.level !== 'normal' && (
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[0.6rem] font-bold ${URGENCY_STYLES[urgency.level].cls}`}>
                      {urgency.label}
                    </span>
                  )}
                </span>
              } />
              {caseRecord.tenderNoticeUrl && (
                <Row label="Notice URL" value={
                  <a href={caseRecord.tenderNoticeUrl} target="_blank" rel="noopener noreferrer" className="text-[var(--signal)] text-xs hover:underline truncate block max-w-[300px]">
                    {caseRecord.tenderNoticeUrl}
                  </a>
                } />
              )}
              {caseRecord.qualificationAuthorityId && (
                <Row label="Qualification Authority" value={<span className="text-gray-400 font-mono text-xs">{caseRecord.qualificationAuthorityId}</span>} />
              )}
              {caseRecord.closedAt && (
                <Row label="Closed At" value={<span className="text-gray-400 font-mono text-xs">{fmtDateTime(caseRecord.closedAt)}</span>} />
              )}
            </div>
          </Section>

          {/* Transition controls */}
          {!isTerminal && (
            <Section title="Actions">
              <CaseTransitionPanel
                caseId={caseRecord.id}
                currentState={caseRecord.workflowState}
                version={caseRecord.version}
                allowedTargets={targets}
                bidDecisionGate={bidDecisionGate}
              />
            </Section>
          )}

          {/* Field provenance */}
          {caseRecord.fieldProvenance.length > 0 && (
            <Section title={`Field Provenance (${caseRecord.fieldProvenance.length})`}>
              <div className="space-y-2">
                {caseRecord.fieldProvenance.map((fp) => (
                  <div key={fp.id} className="flex items-start gap-3 text-xs">
                    <span className="text-gray-500 font-mono flex-shrink-0 w-40">{fp.fieldName}</span>
                    <span className="text-gray-400">{fp.provenanceKind}{fp.sourceChannel ? ` · ${fp.sourceChannel}` : ''}</span>
                    <span className="text-gray-600 ml-auto font-mono">{fmtDateTime(fp.updatedAt)}</span>
                  </div>
                ))}
              </div>
            </Section>
          )}
        </div>

        {/* Right column: notes + timeline + artifacts */}
        <div className="space-y-4">
          {/* Qualification checklist */}
          <Section title={`Checklist (${caseRecord.checklistItems.filter((i) => i.completed).length}/${caseRecord.checklistItems.length})`}>
            <CaseChecklistPanel
              caseId={caseRecord.id}
              items={caseRecord.checklistItems.map((i) => ({
                id: i.id,
                title: i.title,
                completed: i.completed,
                completedBy: i.completedBy,
                completedAt: i.completedAt?.toISOString() ?? null,
                createdBy: i.createdBy,
                createdAt: i.createdAt.toISOString(),
              }))}
            />
          </Section>

          {/* Work notes */}
          <Section title={`Notes (${caseRecord.notes.length})`}>
            <CaseNotesPanel
              caseId={caseRecord.id}
              notes={caseRecord.notes.map((n) => ({
                id: n.id,
                authorId: n.authorId,
                body: n.body,
                createdAt: n.createdAt.toISOString(),
              }))}
            />
          </Section>

          {/* Event timeline */}
          <Section title={`Timeline (${caseRecord.events.length})`}>
            {caseRecord.events.length === 0 ? (
              <p className="text-gray-500 text-sm">No events recorded.</p>
            ) : (
              <div className="space-y-3">
                {caseRecord.events.map((evt) => (
                  <div key={evt.id} className="relative pl-4 border-l border-[var(--surface-border)]">
                    <div className="absolute left-0 top-1.5 -translate-x-1/2 w-2 h-2 rounded-full bg-[var(--accent)]" />
                    <div className="text-xs font-mono text-[var(--accent)]">
                      {evt.type.replace(/_/g, ' ')}
                    </div>
                    {evt.fromState && evt.toState && (
                      <div className="flex items-center gap-1 mt-0.5">
                        <WorkflowBadge state={evt.fromState} />
                        <span className="text-gray-600 text-xs">→</span>
                        <WorkflowBadge state={evt.toState} />
                      </div>
                    )}
                    <div className="text-[0.65rem] text-gray-600 mt-1 font-mono">
                      {fmtDateTime(evt.occurredAt)}{evt.originChannel ? ` · ${evt.originChannel}` : ''}{evt.actorId ? ` · ${evt.actorId}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>

          {/* Artifacts */}
          <Section title={`Artifacts (${caseRecord.artifacts.length})`}>
            {caseRecord.artifacts.length === 0 ? (
              <p className="text-gray-500 text-sm">No artifacts attached.</p>
            ) : (
              <div className="space-y-2">
                {caseRecord.artifacts.map((art) => (
                  <div key={art.id} className="rounded-lg border border-[var(--surface-border)] bg-[var(--background)] px-3 py-2">
                    <div className="text-xs text-white">{art.originalFileName ?? art.storageKey}</div>
                    <div className="text-[0.65rem] text-gray-500 font-mono mt-0.5">{art.role} · {art.contentType ?? 'unknown'}</div>
                    <div className="text-[0.65rem] text-gray-600 mt-0.5">{fmtDateTime(art.attachedAt)}</div>
                  </div>
                ))}
              </div>
            )}
          </Section>

          {/* Timestamps */}
          <Section title="Timestamps">
            <div className="space-y-2 text-xs">
              <Row label="Created" value={<span className="text-gray-400 font-mono">{fmtDateTime(caseRecord.createdAt)}</span>} />
              <Row label="Updated" value={<span className="text-gray-400 font-mono">{fmtDateTime(caseRecord.updatedAt)}</span>} />
              <Row label="State Changed" value={<span className="text-gray-400 font-mono">{fmtDateTime(caseRecord.workflowStateChangedAt)}</span>} />
            </div>
          </Section>
        </div>
      </div>
    </DashboardShell>
  )
}

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-xl border p-4 border-[var(--surface-border)] bg-[var(--surface)]">
      <h2 className="text-xs font-mono uppercase tracking-widest text-gray-500 mb-3">{title}</h2>
      {children}
    </div>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 justify-between">
      <span className="text-gray-500 text-xs flex-shrink-0">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  )
}
