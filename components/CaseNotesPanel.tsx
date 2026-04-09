'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

interface Note {
  id: string
  authorId: string
  body: string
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

export default function CaseNotesPanel({
  caseId,
  notes: initialNotes,
}: {
  caseId: string
  notes: Note[]
}) {
  const router = useRouter()
  const [body, setBody] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!body.trim()) return

    setPending(true)
    setError(null)
    try {
      const res = await fetch(`/api/cases/${caseId}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: body.trim(), authorId: 'web-operator' }),
      })
      if (!res.ok) {
        const data = await res.json()
        setError(data.error ?? `Failed (${res.status})`)
        return
      }
      setBody('')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-3">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Add a note..."
          className="flex-1 rounded-lg border border-[var(--surface-border)] bg-[var(--background)] px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-[var(--accent)]/50"
        />
        <button
          type="submit"
          disabled={pending || !body.trim()}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30 hover:bg-[var(--accent)]/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {pending ? '...' : 'Post'}
        </button>
      </form>

      {error && (
        <div className="text-xs text-red-400 bg-red-950/30 border border-red-800/40 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      {initialNotes.length === 0 ? (
        <p className="text-gray-500 text-sm">No notes yet.</p>
      ) : (
        <div className="space-y-2">
          {initialNotes.map((note) => (
            <div
              key={note.id}
              className="rounded-lg border border-[var(--surface-border)] bg-[var(--background)] px-3 py-2"
            >
              <div className="text-xs text-gray-300 whitespace-pre-wrap">{note.body}</div>
              <div className="text-[0.65rem] text-gray-600 mt-1 font-mono">
                {note.authorId} &middot; {fmtDateTime(note.createdAt)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
