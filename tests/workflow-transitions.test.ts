import test from 'node:test'
import assert from 'node:assert/strict'

import { EventType, WorkflowState } from '../lib/generated/prisma/enums.ts'
import { TERMINAL_STATES, allowedTargets, evaluateTransitionGuard } from '../lib/workflow-transitions.ts'

test('evaluateTransitionGuard rejects transitions out of terminal states', () => {
  const result = evaluateTransitionGuard(
    WorkflowState.closed_no_bid,
    WorkflowState.response_preparation,
  )

  assert.equal(result.allowed, false)
  assert.match(result.reason ?? '', /terminal state/i)
})

test('evaluateTransitionGuard rejects no-op transitions', () => {
  const result = evaluateTransitionGuard(
    WorkflowState.bid_decision_pending,
    WorkflowState.bid_decision_pending,
  )

  assert.equal(result.allowed, false)
  assert.match(result.reason ?? '', /already in state/i)
})

test('evaluateTransitionGuard rejects undefined graph edges', () => {
  const result = evaluateTransitionGuard(
    WorkflowState.intake_draft,
    WorkflowState.submission_ready,
  )

  assert.equal(result.allowed, false)
  assert.match(result.reason ?? '', /No transition defined/i)
})

test('evaluateTransitionGuard accepts valid graph edges with the right event type', () => {
  const result = evaluateTransitionGuard(
    WorkflowState.bid_decision_pending,
    WorkflowState.response_preparation,
  )

  assert.equal(result.allowed, true)
  assert.equal(result.transitionDef?.eventType, EventType.case_bid_decision_go)
})

test('allowedTargets enumerates the canonical forward and no-bid options', () => {
  assert.deepEqual(allowedTargets(WorkflowState.qualification_review), [
    WorkflowState.bid_decision_pending,
    WorkflowState.closed_no_bid,
    WorkflowState.closed_cancelled,
  ])
})

test('TERMINAL_STATES contains all closing states and excludes submitted', () => {
  assert.equal(TERMINAL_STATES.has(WorkflowState.closed_won), true)
  assert.equal(TERMINAL_STATES.has(WorkflowState.closed_lost), true)
  assert.equal(TERMINAL_STATES.has(WorkflowState.closed_no_bid), true)
  assert.equal(TERMINAL_STATES.has(WorkflowState.closed_cancelled), true)
  assert.equal(TERMINAL_STATES.has(WorkflowState.submitted), false)
})
