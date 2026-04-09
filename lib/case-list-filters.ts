import { computeDeadlineUrgency } from './deadline-urgency.ts'

export interface CaseListItem {
  id: string
  caseNumber: string
  tenderReference: string
  issuingAuthority: string
  submissionDeadline: Date | string
  assignedTo: string | null
  workflowState: string
  createdAt: Date | string
}

export interface CaseListFilterInput {
  q?: string
  state?: string
  assignee?: string
  urgency?: string
  sort?: string
  now?: Date
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

function isUrgent(level: string | null | undefined): boolean {
  return level === 'overdue' || level === 'critical' || level === 'warning'
}

function urgencyRank(level: string | null | undefined): number {
  switch (level) {
    case 'overdue':
      return 0
    case 'critical':
      return 1
    case 'warning':
      return 2
    case 'approaching':
      return 3
    case 'normal':
      return 4
    default:
      return 5
  }
}

export function applyCaseListFilters(cases: CaseListItem[], filters: CaseListFilterInput): CaseListItem[] {
  const q = normalizeText(filters.q)
  const state = normalizeText(filters.state)
  const assignee = normalizeText(filters.assignee)
  const urgency = normalizeText(filters.urgency)
  const sort = normalizeText(filters.sort) || 'created'

  const scopedNow = filters.now

  const filtered = cases.filter((item) => {
    if (q) {
      const haystack = [item.caseNumber, item.tenderReference, item.issuingAuthority, item.assignedTo]
        .map((value) => normalizeText(value))
        .join(' ')
      if (!haystack.includes(q)) {
        return false
      }
    }

    if (state && state !== 'all' && normalizeText(item.workflowState) !== state) {
      return false
    }

    if (assignee && assignee !== 'all') {
      if (assignee === 'unassigned') {
        if (normalizeText(item.assignedTo) !== '') {
          return false
        }
      } else if (normalizeText(item.assignedTo) !== assignee) {
        return false
      }
    }

    const deadlineUrgency = computeDeadlineUrgency(item.submissionDeadline, item.workflowState, scopedNow)
    if (urgency === 'urgent' && !isUrgent(deadlineUrgency?.level)) {
      return false
    }

    return true
  })

  return filtered.sort((a, b) => {
    if (sort === 'urgency') {
      const urgencyA = computeDeadlineUrgency(a.submissionDeadline, a.workflowState, scopedNow)
      const urgencyB = computeDeadlineUrgency(b.submissionDeadline, b.workflowState, scopedNow)
      const rankDiff = urgencyRank(urgencyA?.level) - urgencyRank(urgencyB?.level)
      if (rankDiff !== 0) {
        return rankDiff
      }
      return new Date(a.submissionDeadline).getTime() - new Date(b.submissionDeadline).getTime()
    }

    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  })
}
