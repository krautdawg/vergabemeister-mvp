'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

interface ChecklistItem {
  id: string
  title: string
  completed: boolean
  completedBy: string | null
  completedAt: string | null
  createdBy: string
  createdAt: string
}

function fmtDateTime(d: string): string {
  try {
    return new Date(d).toLocaleString('en-US', {
      month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    })
  } catch {
    return d
  }
}

export default function CaseChecklistPanel({
  caseId,
  items: initialItems,
}: {
  caseId: string
  items: ChecklistItem[]
}) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [pending, setPending] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return

    setPending(true)
    setError(null)
    try {
      const res = await fetch(`/api/cases/${caseId}/checklist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim() }),
      })
      if (!res.ok) {
        const data = await res.json()
        setError(data.error ?? `Failed (${res.status})`)
        return
      }
      setTitle('')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error')
    } finally {
      setPending(false)
    }
  }

  async function handleToggle(item: ChecklistItem) {
    setTogglingId(item.id)
    setError(null)
    try {
      const res = await fetch(`/api/cases/${caseId}/checklist/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: !item.completed }),
      })
      if (!res.ok) {
        const data = await res.json()
        setError(data.error ?? `Failed (${res.status})`)
        return
      }
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error')
    } finally {
      setTogglingId(null)
    }
  }

  const doneCount = initialItems.filter((i) => i.completed).length
  const totalCount = initialItems.length

  return (
    <div className="space-y-3">
      {/* Progress summary */}
      {totalCount > 0 && (
        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-[var(--background)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${Math.round((doneCount / totalCount) * 100)}%` }}
            />
          </div>
          <span className="text-[0.65rem] text-gray-500 font-mono flex-shrink-0">
            {doneCount}/{totalCount}
          </span>
        </div>
      )}

      {/* Add item form */}
      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add checklist item..."
          className="flex-1 rounded-lg border border-[var(--surface-border)] bg-[var(--background)] px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-[var(--accent)]/50"
        />
        <button
          type="submit"
          disabled={pending || !title.trim()}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30 hover:bg-[var(--accent)]/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {pending ? '...' : 'Add'}
        </button>
      </form>

      {error && (
        <div className="text-xs text-red-400 bg-red-950/30 border border-red-800/40 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      {/* Checklist items */}
      {initialItems.length === 0 ? (
        <p className="text-gray-500 text-sm">No checklist items yet.</p>
      ) : (
        <div className="space-y-1">
          {initialItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleToggle(item)}
              disabled={togglingId === item.id}
              className="w-full flex items-start gap-2.5 rounded-lg border border-[var(--surface-border)] bg-[var(--background)] px-3 py-2 text-left hover:border-[var(--accent)]/30 transition-colors disabled:opacity-60"
            >
              {/* Checkbox indicator */}
              <span
                className={`mt-0.5 flex-shrink-0 w-3.5 h-3.5 rounded border flex items-center justify-center text-[0.55rem] ${
                  item.completed
                    ? 'bg-[var(--accent)]/20 border-[var(--accent)]/50 text-[var(--accent)]'
                    : 'border-gray-600 text-transparent'
                }`}
              >
                {item.completed ? '✓' : ''}
              </span>
              <div className="flex-1 min-w-0">
                <div
                  className={`text-xs ${
                    item.completed ? 'text-gray-500 line-through' : 'text-gray-300'
                  }`}
                >
                  {item.title}
                </div>
                {item.completed && item.completedBy && (
                  <div className="text-[0.6rem] text-gray-600 font-mono mt-0.5">
                    {item.completedBy} &middot; {item.completedAt ? fmtDateTime(item.completedAt) : ''}
                  </div>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
