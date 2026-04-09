import { ReactNode } from 'react'
import NavLinks from './NavLinks'
import LogoutButton from './LogoutButton'

export default function DashboardShell({
  children,
  title,
}: {
  children: ReactNode
  title: string
}) {
  return (
    <div className="flex min-h-screen" style={{ background: 'var(--background)' }}>
      {/* Sidebar */}
      <aside
        className="w-52 flex-shrink-0 flex flex-col border-r"
        style={{ background: 'var(--surface)', borderColor: 'var(--surface-border)' }}
      >
        <div
          className="px-4 py-4 border-b"
          style={{ borderColor: 'var(--surface-border)' }}
        >
          <div className="text-sm font-bold text-white tracking-tight">VergabeMeister</div>
          <div className="text-[0.65rem] mt-0.5 font-mono uppercase tracking-widest" style={{ color: 'var(--accent)' }}>
            Milestone 3 MVP
          </div>
        </div>

        <NavLinks />

        <div className="border-t pb-2" style={{ borderColor: 'var(--surface-border)' }}>
          <LogoutButton />
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-auto flex flex-col">
        <header
          className="px-6 py-3 border-b flex items-center"
          style={{ borderColor: 'var(--surface-border)' }}
        >
          <h1 className="text-sm font-semibold text-white">{title}</h1>
          <div className="ml-auto text-xs text-gray-500 font-mono">
            {new Date().toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </div>
        </header>
        <div className="flex-1 p-6">{children}</div>
      </main>
    </div>
  )
}
