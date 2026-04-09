import Link from 'next/link'

interface CaseListFiltersProps {
  filters: {
    q?: string
    state?: string
    assignee?: string
    urgency?: string
    sort?: string
  }
  assignees: string[]
  visibleCount: number
  totalCount: number
}

const STATE_OPTIONS = [
  { value: 'all', label: 'All states' },
  { value: 'intake_draft', label: 'Intake Draft' },
  { value: 'intake_complete', label: 'Intake Complete' },
  { value: 'qualification_review', label: 'Qualification Review' },
  { value: 'bid_decision_pending', label: 'Bid Decision' },
  { value: 'response_preparation', label: 'Response Preparation' },
  { value: 'submission_ready', label: 'Submission Ready' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'closed_won', label: 'Won' },
  { value: 'closed_lost', label: 'Lost' },
  { value: 'closed_no_bid', label: 'No Bid' },
  { value: 'closed_cancelled', label: 'Cancelled' },
] as const

export default function CaseListFilters({ filters, assignees, visibleCount, totalCount }: CaseListFiltersProps) {
  return (
    <form method="GET" className="mb-4 rounded-xl border border-[var(--surface-border)] bg-[var(--surface)] p-4">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-gray-500">Operator queue</div>
          <div className="text-sm text-gray-400 mt-1">
            Showing <span className="text-white">{visibleCount}</span> of <span className="text-white">{totalCount}</span> cases
          </div>
        </div>
        <Link href="/cases" className="text-xs text-gray-500 hover:text-white transition-colors">
          Clear filters
        </Link>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        <label className="block xl:col-span-2">
          <span className="mb-1 block text-[0.65rem] font-mono uppercase tracking-widest text-gray-500">Search</span>
          <input
            type="text"
            name="q"
            defaultValue={filters.q ?? ''}
            placeholder="Case, tender, authority, assignee"
            className="w-full rounded-lg border border-[var(--surface-border)] bg-[var(--background)] px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-[var(--accent)]/50"
          />
        </label>

        <SelectField name="state" label="State" defaultValue={filters.state ?? 'all'} options={STATE_OPTIONS} />

        <SelectField
          name="assignee"
          label="Assignee"
          defaultValue={filters.assignee ?? 'all'}
          options={[
            { value: 'all', label: 'All assignees' },
            { value: 'unassigned', label: 'Unassigned' },
            ...assignees.map((assignee) => ({ value: assignee, label: assignee })),
          ]}
        />

        <SelectField
          name="urgency"
          label="Urgency"
          defaultValue={filters.urgency ?? 'all'}
          options={[
            { value: 'all', label: 'All deadlines' },
            { value: 'urgent', label: 'Urgent only' },
          ]}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <SelectField
          name="sort"
          label="Sort"
          defaultValue={filters.sort ?? 'created'}
          options={[
            { value: 'created', label: 'Newest first' },
            { value: 'urgency', label: 'Urgency first' },
          ]}
          compact
        />

        <button
          type="submit"
          className="h-10 px-4 rounded-lg text-xs font-medium transition-colors bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30 hover:bg-[var(--accent)]/25"
        >
          Apply
        </button>
      </div>
    </form>
  )
}

function SelectField({
  name,
  label,
  defaultValue,
  options,
  compact = false,
}: {
  name: string
  label: string
  defaultValue: string
  options: ReadonlyArray<{ value: string; label: string }>
  compact?: boolean
}) {
  return (
    <label className={compact ? 'block min-w-44' : 'block'}>
      <span className="mb-1 block text-[0.65rem] font-mono uppercase tracking-widest text-gray-500">{label}</span>
      <select
        name={name}
        defaultValue={defaultValue}
        className="w-full rounded-lg border border-[var(--surface-border)] bg-[var(--background)] px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--accent)]/50"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
