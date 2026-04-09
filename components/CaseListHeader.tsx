'use client'

import { useState } from 'react'
import CaseCreateForm from './CaseCreateForm'

export default function CaseListHeader() {
  const [showForm, setShowForm] = useState(false)

  if (showForm) {
    return <CaseCreateForm onCancel={() => setShowForm(false)} />
  }

  return (
    <div className="flex justify-end gap-2 mb-4">
      <button
        onClick={() => setShowForm(true)}
        className="px-4 py-1.5 rounded-lg text-xs font-medium transition-colors bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30 hover:bg-[var(--accent)]/25"
      >
        + New Case
      </button>
    </div>
  )
}
