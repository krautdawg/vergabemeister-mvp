import test from 'node:test'
import assert from 'node:assert/strict'

import { WorkflowState } from '../lib/generated/prisma/enums.ts'
import { assertChecklistCaseMutable } from '../lib/checklist-guards.ts'

test('workflow checklist guard blocks closed_won cases from future mutations', () => {
  assert.throws(
    () => assertChecklistCaseMutable(WorkflowState.closed_won),
    /terminal state/i,
  )
})

test('workflow checklist guard still allows active review states', () => {
  assert.doesNotThrow(() => assertChecklistCaseMutable(WorkflowState.bid_decision_pending))
})
