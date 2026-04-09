import test from 'node:test'
import assert from 'node:assert/strict'

import { applyCaseListFilters, type CaseListItem } from '../lib/case-list-filters.ts'

const CASES: CaseListItem[] = [
  {
    id: '1',
    caseNumber: 'VM-2026-0001',
    tenderReference: 'Berlin School Tablets',
    issuingAuthority: 'Berlin Education Office',
    submissionDeadline: new Date('2026-04-08T12:00:00Z'),
    assignedTo: 'alice',
    workflowState: 'qualification_review',
    createdAt: new Date('2026-04-01T09:00:00Z'),
  },
  {
    id: '2',
    caseNumber: 'VM-2026-0002',
    tenderReference: 'Munich IT Support',
    issuingAuthority: 'Munich Procurement',
    submissionDeadline: new Date('2026-04-14T12:00:00Z'),
    assignedTo: null,
    workflowState: 'intake_complete',
    createdAt: new Date('2026-04-02T09:00:00Z'),
  },
  {
    id: '3',
    caseNumber: 'VM-2026-0003',
    tenderReference: 'Hamburg WiFi Expansion',
    issuingAuthority: 'Hamburg Schools',
    submissionDeadline: new Date('2026-04-25T12:00:00Z'),
    assignedTo: 'bob',
    workflowState: 'submitted',
    createdAt: new Date('2026-04-03T09:00:00Z'),
  },
]

test('applyCaseListFilters matches free-text search across key case fields', () => {
  const result = applyCaseListFilters(CASES, {
    q: 'munich',
    now: new Date('2026-04-07T09:00:00Z'),
  })

  assert.deepEqual(result.map((item) => item.id), ['2'])
})

test('applyCaseListFilters filters by state and unassigned queue', () => {
  const result = applyCaseListFilters(CASES, {
    state: 'intake_complete',
    assignee: 'unassigned',
    now: new Date('2026-04-07T09:00:00Z'),
  })

  assert.deepEqual(result.map((item) => item.id), ['2'])
})

test('applyCaseListFilters can isolate urgent non-terminal work and sort by urgency first', () => {
  const result = applyCaseListFilters(CASES, {
    urgency: 'urgent',
    sort: 'urgency',
    now: new Date('2026-04-07T09:00:00Z'),
  })

  assert.deepEqual(result.map((item) => item.id), ['1', '2'])
})

test('applyCaseListFilters excludes closed and submitted cases from urgent views', () => {
  const result = applyCaseListFilters(CASES, {
    urgency: 'urgent',
    now: new Date('2026-04-07T09:00:00Z'),
  })

  assert.equal(result.some((item) => item.id === '3'), false)
})
