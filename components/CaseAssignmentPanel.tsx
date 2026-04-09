'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { extractApiErrorMessage } from '@/lib/api-error'

export default function CaseAssignmentPanel({
  caseId,
  assignedTo,
  isTerminal,
}: {
  caseId: string
  assignedTo: string | null
  isTerminal: boolean
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(assignedTo ?? '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSave() {
    setPending(true)
    setError(null)
    try {
      const res = await fetch(`/api/cases/${caseId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignedTo: value.trim() || null,
          actorId: 'web-operator',
        }),
      })
      if (!res.ok) {
        setError(await extractApiErrorMessage(res, 'Assignment save failed'))
        return
      }

      setEditing(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error')
    } finally {
      setPending(false)
    }
  }

  if (isTerminal) {
    return (
      <span className="text-gray-500 text-xs">{assignedTo ?? 'Unassigned'}</span>
    )
  }

  if (!editing) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="text-xs text-[var(--accent)] hover:underline"
      >
        {assignedTo ?? 'Unassigned'}
      </button>
    )
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1">
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Operator name"
          className="rounded border border-[var(--surface-border)] bg-[var(--background)] px-2 py-0.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-[var(--accent)]/50 w-32"
          autoFocus
        />
        <button
          onClick={handleSave}
          disabled={pending}
          className="text-[0.65rem] text-[var(--accent)] hover:underline disabled:opacity-50"
        >
          Save
        </button>
        <button
          onClick={() => {
            setEditing(false)
            setValue(assignedTo ?? '')
            setError(null)
          }}
          className="text-[0.65rem] text-gray-500 hover:underline"
        >
          Cancel
        </button>
      </div>
      {error && (
        <div className="text-xs text-red-400 bg-red-950/30 border border-red-800/40 rounded px-2 py-1">
          {error}
        </div>
      )}
    </div>
  )
}
