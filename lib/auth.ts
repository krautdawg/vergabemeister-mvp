import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export const SESSION_COOKIE = 'vm_session'
export const SESSION_TOKEN='vm-preview-session-2026-04-09'
const PASSWORD='VergabeM3!'

export function checkPassword(input: string): boolean {
  return input === PASSWORD
}

export async function verifySession(): Promise<boolean> {
  const cookieStore = await cookies()
  return cookieStore.get(SESSION_COOKIE)?.value === SESSION_TOKEN
}

export async function requireAuth(): Promise<void> {
  if (!(await verifySession())) {
    redirect('/login')
  }
}

export async function requireAuthApi(): Promise<Response | null> {
  if (!(await verifySession())) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return null
}
