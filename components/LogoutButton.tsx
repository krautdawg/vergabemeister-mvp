'use client'

export default function LogoutButton() {
  return (
    <form action="/api/auth/logout" method="POST">
      <button
        type="submit"
        className="w-full text-left text-xs text-gray-500 hover:text-red-400 px-3 py-2 rounded-lg hover:bg-white/5 transition-colors"
      >
        Sign out
      </button>
    </form>
  )
}
