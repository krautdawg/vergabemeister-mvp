'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function CaseCreateForm({ onCancel }: { onCancel: () => void }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setPending(true)
    setError(null)

    const form = new FormData(e.currentTarget)
    const body = {
      commandKey: crypto.randomUUID(),
      tenderReference: form.get('tenderReference'),
      issuingAuthority: form.get('issuingAuthority'),
      publicationDate: form.get('publicationDate'),
      submissionDeadline: form.get('submissionDeadline'),
      tenderNoticeUrl: form.get('tenderNoticeUrl') || undefined,
      channel: 'web' as const,
      actorId: 'web-operator',
    }

    try {
      const res = await fetch('/api/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (!res.ok) {
        const data = await res.json()
        setError(data.error ?? `Creation failed (${res.status})`)
        return
      }

      const data = await res.json()
      router.push(`/cases/${data.caseId}`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="rounded-xl border p-4 border-[var(--surface-border)] bg-[var(--surface)]">
      <h2 className="text-xs font-mono uppercase tracking-widest text-gray-500 mb-4">New Case</h2>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Tender Reference" name="tenderReference" required placeholder="e.g. 2026/S 042-112345" />
        <Field label="Issuing Authority" name="issuingAuthority" required placeholder="e.g. Stadtverwaltung Musterstadt" />

        <div className="grid grid-cols-2 gap-4">
          <Field label="Publication Date" name="publicationDate" type="date" required />
          <Field label="Submission Deadline" name="submissionDeadline" type="date" required />
        </div>

        <Field label="Notice URL (optional)" name="tenderNoticeUrl" type="url" placeholder="https://..." />

        {error && (
          <div className="text-xs text-red-400 bg-red-950/30 border border-red-800/40 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="submit"
            disabled={pending}
            className="px-4 py-1.5 rounded-lg text-xs font-medium transition-colors bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30 hover:bg-[var(--accent)]/25 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {pending ? 'Creating...' : 'Create Case'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="px-4 py-1.5 rounded-lg text-xs font-medium transition-colors text-gray-400 border border-[var(--surface-border)] hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}

function Field({
  label,
  name,
  type = 'text',
  required = false,
  placeholder,
}: {
  label: string
  name: string
  type?: string
  required?: boolean
  placeholder?: string
}) {
  return (
    <div>
      <label htmlFor={name} className="block text-xs text-gray-400 mb-1">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        className="w-full rounded-lg border border-[var(--surface-border)] bg-[var(--background)] px-3 py-1.5 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-[var(--accent)]/50 focus:ring-1 focus:ring-[var(--accent)]/30"
      />
    </div>
  )
}
