import test from 'node:test'
import assert from 'node:assert/strict'

import { computeDeadlineUrgency } from '../lib/deadline-urgency.ts'

test('computeDeadlineUrgency returns overdue for past deadlines', () => {
  const result = computeDeadlineUrgency(
    new Date('2026-04-06T12:00:00Z'),
    'qualification_review',
    new Date('2026-04-07T09:00:00Z'),
  )

  assert.deepEqual(result, {
    level: 'overdue',
    daysRemaining: -1,
    label: '1 day overdue',
  })
})

test('computeDeadlineUrgency returns critical at the due-today boundary', () => {
  const result = computeDeadlineUrgency(
    new Date('2026-04-07T18:00:00Z'),
    'qualification_review',
    new Date('2026-04-07T09:00:00Z'),
  )

  assert.deepEqual(result, {
    level: 'critical',
    daysRemaining: 0,
    label: 'Due today',
  })
})

test('computeDeadlineUrgency steps through critical, warning, approaching, and normal thresholds', () => {
  const now = new Date('2026-04-07T09:00:00Z')

  assert.equal(computeDeadlineUrgency(new Date('2026-04-10T12:00:00Z'), 'qualification_review', now)?.level, 'critical')
  assert.equal(computeDeadlineUrgency(new Date('2026-04-14T12:00:00Z'), 'qualification_review', now)?.level, 'warning')
  assert.equal(computeDeadlineUrgency(new Date('2026-04-21T12:00:00Z'), 'qualification_review', now)?.level, 'approaching')
  assert.equal(computeDeadlineUrgency(new Date('2026-04-22T12:00:00Z'), 'qualification_review', now)?.level, 'normal')
})

test('computeDeadlineUrgency returns null for submitted and closed cases', () => {
  const deadline = new Date('2026-04-10T12:00:00Z')
  const now = new Date('2026-04-07T09:00:00Z')

  assert.equal(computeDeadlineUrgency(deadline, 'submitted', now), null)
  assert.equal(computeDeadlineUrgency(deadline, 'closed_won', now), null)
})
