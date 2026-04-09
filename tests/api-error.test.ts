import test from 'node:test'
import assert from 'node:assert/strict'

import { extractApiErrorMessage } from '../lib/api-error.ts'

test('extractApiErrorMessage prefers the server-provided error field', async () => {
  const response = new Response(JSON.stringify({ error: 'Assignment failed hard' }), {
    status: 400,
    headers: { 'Content-Type': 'application/json' },
  })

  const message = await extractApiErrorMessage(response, 'Save failed')
  assert.equal(message, 'Assignment failed hard')
})

test('extractApiErrorMessage falls back to the status when the body has no error field', async () => {
  const response = new Response(JSON.stringify({ detail: 'No structured error' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' },
  })

  const message = await extractApiErrorMessage(response, 'Save failed')
  assert.equal(message, 'Save failed (503)')
})

test('extractApiErrorMessage falls back cleanly when the body is invalid JSON', async () => {
  const response = new Response('not-json', {
    status: 500,
    headers: { 'Content-Type': 'application/json' },
  })

  const message = await extractApiErrorMessage(response, 'Save failed')
  assert.equal(message, 'Save failed (500)')
})
