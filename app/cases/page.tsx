import { requireAuth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import DashboardShell from '@/components/DashboardShell'
import CaseListHeader from '@/components/CaseListHeader'
import CaseListFilters from '@/components/CaseListFilters'
import Link from 'next/link'
import { computeDeadlineUrgency, URGENCY_STYLES } from '@/lib/deadline-urgency'
import { applyCaseListFilters } from '@/lib/case-list-filters'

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

function DeadlineCell({ deadline, workflowState }: { deadline: Date | string; workflowState: string }) {
  const urgency = computeDeadlineUrgency(deadline, workflowState)
  if (!urgency) {
    return <span className="text-gray-500">{fmtDate(deadline)}</span>
  }
  const style = URGENCY_STYLES[urgency.level]
  return (
    <span className="inline-flex items-center gap-1.5">
      {(urgency.level === 'overdue' || urgency.level === 'critical' || urgency.level === 'warning') && (
        <span className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[0.6rem] font-bold ${style.cls}`}>
          {urgency.label}
        </span>
      )}
      <span className={urgency.level === 'normal' ? 'text-gray-400' : style.cls.split(' ')[0]}>
        {fmtDate(deadline)}
      </span>
    </span>
  )
}

function readSearchParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0]
  }
  return value
}

export default async function CasesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  await requireAuth()

  const query = await searchParams
  const filters = {
    q: readSearchParam(query.q),
    state: readSearchParam(query.state) ?? 'all',
    assignee: readSearchParam(query.assignee) ?? 'all',
    urgency: readSearchParam(query.urgency) ?? 'all',
    sort: readSearchParam(query.sort) ?? 'created',
  }

  const cases = await prisma.case.findMany({
    take: 50,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      caseNumber: true,
      tenderReference: true,
      issuingAuthority: true,
      publicationDate: true,
      submissionDeadline: true,
      assignedTo: true,
      workflowState: true,
      createdAt: true,
    },
  })

  const filteredCases = applyCaseListFilters(cases, filters)
  const assignees = Array.from(new Set(cases.map((item) => item.assignedTo).filter((value): value is string => Boolean(value)))).sort((a, b) => a.localeCompare(b))

  return (
    <DashboardShell title="Cases">
      <CaseListHeader />
      <CaseListFilters filters={filters} assignees={assignees} visibleCount={filteredCases.length} totalCount={cases.length} />

      {filteredCases.length === 0 ? (
        <div className="rounded-xl border p-8 text-center border-[var(--surface-border)] bg-[var(--surface)]">
          <p className="text-gray-500 text-sm">
            {cases.length === 0
              ? 'No cases yet. Use the button above to create your first case.'
              : 'No cases match the current queue filters.'}
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface)] overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--surface-border)] text-left">
                <th className="px-4 py-3 text-xs font-mono uppercase tracking-widest text-gray-500">Case</th>
                <th className="px-4 py-3 text-xs font-mono uppercase tracking-widest text-gray-500">Tender</th>
                <th className="px-4 py-3 text-xs font-mono uppercase tracking-widest text-gray-500">Authority</th>
                <th className="px-4 py-3 text-xs font-mono uppercase tracking-widest text-gray-500">Deadline</th>
                <th className="px-4 py-3 text-xs font-mono uppercase tracking-widest text-gray-500">Assigned</th>
                <th className="px-4 py-3 text-xs font-mono uppercase tracking-widest text-gray-500">State</th>
                <th className="px-4 py-3 text-xs font-mono uppercase tracking-widest text-gray-500">Created</th>
              </tr>
            </thead>
            <tbody>
              {filteredCases.map((c) => (
                <tr key={c.id} className="border-b border-[var(--surface-border)] last:border-b-0 hover:bg-white/[0.02] transition-colors">
                  <td className="px-4 py-3">
                    <Link href={`/cases/${c.id}`} className="text-[var(--accent)] hover:underline font-mono text-xs">
                      {c.caseNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-white max-w-[200px] truncate">{c.tenderReference}</td>
                  <td className="px-4 py-3 text-gray-400 max-w-[180px] truncate">{c.issuingAuthority}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    <DeadlineCell deadline={c.submissionDeadline} workflowState={c.workflowState} />
                  </td>
                  <td className="px-4 py-3 text-gray-400 text-xs max-w-[120px] truncate">{c.assignedTo ?? '—'}</td>
                  <td className="px-4 py-3"><WorkflowBadge state={c.workflowState} /></td>
                  <td className="px-4 py-3 text-gray-500 font-mono text-xs">{fmtDate(c.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardShell>
  )
}
