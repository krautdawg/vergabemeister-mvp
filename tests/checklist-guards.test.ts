import test from 'node:test'
import assert from 'node:assert/strict'

import { WorkflowState } from '../lib/generated/prisma/enums.ts'
import { assertChecklistCaseMutable, ChecklistMutationGuardError } from '../lib/checklist-guards.ts'

test('assertChecklistCaseMutable rejects terminal workflow states', () => {
  assert.throws(
    () => assertChecklistCaseMutable(WorkflowState.closed_no_bid),
    (error: unknown) => {
      assert.ok(error instanceof ChecklistMutationGuardError)
      assert.match(error.message, /terminal state/i)
      return true
    },
  )
})

test('assertChecklistCaseMutable allows active workflow states', () => {
  assert.doesNotThrow(() => assertChecklistCaseMutable(WorkflowState.qualification_review))
  assert.doesNotThrow(() => assertChecklistCaseMutable(WorkflowState.bid_decision_pending))
})
