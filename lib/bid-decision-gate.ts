import { computeDeadlineUrgency, type DeadlineUrgency } from './deadline-urgency.ts'

export interface BidDecisionChecklistItem {
  id: string
  title: string
  completed: boolean
}

export interface BidDecisionGateMessage {
  kind: 'blocker' | 'warning'
  code: 'missing_checklist' | 'incomplete_checklist' | 'deadline_overdue' | 'deadline_critical' | 'deadline_warning'
  message: string
}

export interface BidDecisionGate {
  active: boolean
  canProceed: boolean
  checklist: {
    total: number
    completed: number
    remaining: number
  }
  deadlineUrgency: DeadlineUrgency | null
  blockers: BidDecisionGateMessage[]
  warnings: BidDecisionGateMessage[]
}

export interface BidDecisionGateInput {
  workflowState: string
  submissionDeadline: Date | string
  checklistItems: BidDecisionChecklistItem[]
  now?: Date
}

const ACTIVE_STATE = 'bid_decision_pending'

export function evaluateBidDecisionGate(input: BidDecisionGateInput): BidDecisionGate | null {
  if (input.workflowState !== ACTIVE_STATE) {
    return null
  }

  const checklistTotal = input.checklistItems.length
  const checklistCompleted = input.checklistItems.filter((item) => item.completed).length
  const checklistRemaining = checklistTotal - checklistCompleted
  const deadlineUrgency = computeDeadlineUrgency(
    input.submissionDeadline,
    input.workflowState,
    input.now,
  )

  const blockers: BidDecisionGateMessage[] = []
  const warnings: BidDecisionGateMessage[] = []

  if (checklistTotal === 0) {
    blockers.push({
      kind: 'blocker',
      code: 'missing_checklist',
      message: 'Add at least one qualification checklist item before advancing to response preparation.',
    })
  } else if (checklistRemaining > 0) {
    blockers.push({
      kind: 'blocker',
      code: 'incomplete_checklist',
      message: `Complete ${checklistRemaining} remaining checklist item${checklistRemaining === 1 ? '' : 's'} before advancing to response preparation.`,
    })
  }

  if (deadlineUrgency?.level === 'overdue') {
    blockers.push({
      kind: 'blocker',
      code: 'deadline_overdue',
      message: `Submission deadline is overdue (${deadlineUrgency.label}); do not move this case into response preparation.`,
    })
  } else if (deadlineUrgency?.level === 'critical') {
    warnings.push({
      kind: 'warning',
      code: 'deadline_critical',
      message: `Submission deadline is critical (${deadlineUrgency.label}); confirm the team can still respond before bidding.`,
    })
  } else if (deadlineUrgency?.level === 'warning') {
    warnings.push({
      kind: 'warning',
      code: 'deadline_warning',
      message: `Submission deadline is approaching (${deadlineUrgency.label}); keep the bid decision tight.`,
    })
  }

  return {
    active: true,
    canProceed: blockers.length === 0,
    checklist: {
      total: checklistTotal,
      completed: checklistCompleted,
      remaining: checklistRemaining,
    },
    deadlineUrgency,
    blockers,
    warnings,
  }
}
