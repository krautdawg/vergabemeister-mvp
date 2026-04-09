import test from 'node:test'
import assert from 'node:assert/strict'

import { evaluateBidDecisionGate } from '../lib/bid-decision-gate.ts'

test('evaluateBidDecisionGate returns null outside bid decision state', () => {
  const result = evaluateBidDecisionGate({
    workflowState: 'qualification_review',
    submissionDeadline: new Date('2026-04-20T12:00:00Z'),
    checklistItems: [],
    now: new Date('2026-04-07T09:00:00Z'),
  })

  assert.equal(result, null)
})

test('evaluateBidDecisionGate blocks bid progression when checklist work is incomplete', () => {
  const result = evaluateBidDecisionGate({
    workflowState: 'bid_decision_pending',
    submissionDeadline: new Date('2026-04-20T12:00:00Z'),
    checklistItems: [
      { id: '1', title: 'Verify eligibility', completed: true },
      { id: '2', title: 'Confirm references', completed: false },
    ],
    now: new Date('2026-04-07T09:00:00Z'),
  })

  assert.ok(result)
  assert.equal(result.canProceed, false)
  assert.equal(result.checklist.remaining, 1)
  assert.equal(result.blockers[0]?.code, 'incomplete_checklist')
})

test('evaluateBidDecisionGate blocks bid progression when the deadline is overdue', () => {
  const result = evaluateBidDecisionGate({
    workflowState: 'bid_decision_pending',
    submissionDeadline: new Date('2026-04-06T12:00:00Z'),
    checklistItems: [{ id: '1', title: 'Verify eligibility', completed: true }],
    now: new Date('2026-04-07T09:00:00Z'),
  })

  assert.ok(result)
  assert.equal(result.canProceed, false)
  assert.equal(result.blockers.some((blocker) => blocker.code === 'deadline_overdue'), true)
})

test('evaluateBidDecisionGate allows bidding with a complete checklist and only warns on near deadlines', () => {
  const result = evaluateBidDecisionGate({
    workflowState: 'bid_decision_pending',
    submissionDeadline: new Date('2026-04-10T12:00:00Z'),
    checklistItems: [
      { id: '1', title: 'Verify eligibility', completed: true },
      { id: '2', title: 'Confirm references', completed: true },
    ],
    now: new Date('2026-04-07T09:00:00Z'),
  })

  assert.ok(result)
  assert.equal(result.canProceed, true)
  assert.equal(result.warnings[0]?.code, 'deadline_critical')
  assert.equal(result.blockers.length, 0)
})
