'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import type { BidDecisionGate } from '@/lib/bid-decision-gate'

const STATE_LABELS: Record<string, string> = {
  intake_draft: 'Intake Draft',
  intake_complete: 'Intake Complete',
  qualification_review: 'Qualification Review',
  bid_decision_pending: 'Bid Decision Pending',
  response_preparation: 'Response Preparation',
  submission_ready: 'Submission Ready',
  submitted: 'Submitted',
  closed_won: 'Won',
  closed_lost: 'Lost',
  closed_no_bid: 'No Bid',
  closed_cancelled: 'Cancelled',
}

export default function CaseTransitionPanel({
  caseId,
  currentState,
  version,
  allowedTargets,
  bidDecisionGate,
}: {
  caseId: string
  currentState: string
  version: number
  allowedTargets: string[]
  bidDecisionGate?: BidDecisionGate | null
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (allowedTargets.length === 0) return null

  const exitStates = new Set(['closed_no_bid', 'closed_cancelled', 'closed_won', 'closed_lost'])
  const forward = allowedTargets.filter((t) => !exitStates.has(t))
  const exits = allowedTargets.filter((t) => exitStates.has(t))
  const goDecisionBlocked =
    currentState === 'bid_decision_pending' &&
    bidDecisionGate?.active &&
    bidDecisionGate.canProceed === false

  function buildPayload(targetState: string) {
    if (currentState !== 'bid_decision_pending' || !bidDecisionGate?.active) {
      return undefined
    }

    return {
      decision: targetState === 'response_preparation' ? 'bid' : targetState === 'closed_no_bid' ? 'no_bid' : 'transition',
      checklistCompleted: bidDecisionGate.checklist.completed,
      checklistTotal: bidDecisionGate.checklist.total,
      checklistRemaining: bidDecisionGate.checklist.remaining,
      deadlineUrgencyLevel: bidDecisionGate.deadlineUrgency?.level ?? null,
      deadlineUrgencyLabel: bidDecisionGate.deadlineUrgency?.label ?? null,
    }
  }

  async function handleTransition(targetState: string) {
    if (targetState === 'response_preparation' && goDecisionBlocked) {
      setError(bidDecisionGate?.blockers.map((blocker) => blocker.message).join(' ') ?? 'Bid decision gate is blocked.')
      return
    }

    setPending(true)
    setError(null)
    try {
      const payload = buildPayload(targetState)
      const res = await fetch(`/api/cases/${caseId}/transition`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commandKey: crypto.randomUUID(),
          targetState,
          channel: 'web',
          actorId: 'web-operator',
          expectedVersion: version,
          ...(payload ? { payload } : {}),
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        setError(data.error ?? `Transition failed (${res.status})`)
        return
      }
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-3">
      <h3 className="text-xs font-mono uppercase tracking-widest text-gray-500">Transitions</h3>

      {bidDecisionGate?.active && (
        <div className="rounded-lg border border-[var(--surface-border)] bg-[var(--background)] px-3 py-3 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-white">Bid decision gate</div>
              <div className="text-[0.65rem] text-gray-500 mt-0.5">
                Checklist {bidDecisionGate.checklist.completed}/{bidDecisionGate.checklist.total}
                {bidDecisionGate.deadlineUrgency ? ` · ${bidDecisionGate.deadlineUrgency.label}` : ''}
              </div>
            </div>
            <span
              className={`inline-flex items-center rounded px-2 py-0.5 text-[0.65rem] font-mono ${
                bidDecisionGate.canProceed
                  ? 'border border-emerald-800/40 bg-emerald-950/40 text-emerald-400'
                  : 'border border-red-800/40 bg-red-950/40 text-red-400'
              }`}
            >
              {bidDecisionGate.canProceed ? 'Ready to bid' : 'Blocked'}
            </span>
          </div>

          {bidDecisionGate.blockers.map((blocker) => (
            <div
              key={blocker.code}
              className="rounded-lg border border-red-800/40 bg-red-950/30 px-3 py-2 text-xs text-red-300"
            >
              {blocker.message}
            </div>
          ))}

          {bidDecisionGate.warnings.map((warning) => (
            <div
              key={warning.code}
              className="rounded-lg border border-amber-800/40 bg-amber-950/20 px-3 py-2 text-xs text-amber-300"
            >
              {warning.message}
            </div>
          ))}
        </div>
      )}

      {forward.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {forward.map((t) => {
            const disabled = pending || (t === 'response_preparation' && goDecisionBlocked)
            return (
              <button
                key={t}
                disabled={disabled}
                onClick={() => handleTransition(t)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30 hover:bg-[var(--accent)]/25 disabled:opacity-50 disabled:cursor-not-allowed"
                title={t === 'response_preparation' && goDecisionBlocked ? 'Complete the bid decision gate blockers first.' : undefined}
              >
                → {STATE_LABELS[t] ?? t}
              </button>
            )
          })}
        </div>
      )}

      {exits.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {exits.map((t) => (
            <button
              key={t}
              disabled={pending}
              onClick={() => handleTransition(t)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-red-950/40 text-red-400 border border-red-800/40 hover:bg-red-950/60 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ✕ {STATE_LABELS[t] ?? t}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="text-xs text-red-400 bg-red-950/30 border border-red-800/40 rounded-lg px-3 py-2">
          {error}
        </div>
      )}
    </div>
  )
}
