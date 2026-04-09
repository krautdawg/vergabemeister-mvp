import { redirect } from 'next/navigation'
import { verifySession } from '@/lib/auth'
import LoginForm from './LoginForm'

export default async function LoginPage() {
  if (await verifySession()) {
    redirect('/')
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center"
      style={{ background: 'var(--background)' }}
    >
      <div
        className="w-full max-w-sm px-8 py-10 rounded-2xl border"
        style={{ background: 'var(--surface)', borderColor: 'var(--surface-border)' }}
      >
        <div className="mb-8">
          <p className="text-[0.65rem] font-mono uppercase tracking-widest mb-2" style={{ color: 'var(--accent)' }}>
            Milestone 3 MVP Preview
          </p>
          <h1 className="text-2xl font-bold text-white">VergabeMeister</h1>
          <p className="text-sm text-gray-500 mt-1">Operator workspace access</p>
        </div>
        <LoginForm />
      </div>
    </div>
  )
}
