'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const NAV = [
  { href: '/', label: 'Cases' },
]

export default function NavLinks() {
  const pathname = usePathname()
  // Find the longest matching nav href so child routes highlight their own entry
  const bestMatch = NAV.filter((n) =>
    n.href === '/' ? pathname === '/' : pathname === n.href || pathname.startsWith(n.href + '/'),
  ).sort((a, b) => b.href.length - a.href.length)[0]

  return (
    <nav className="flex-1 p-3 space-y-0.5">
      {NAV.map((item) => {
        const active = bestMatch?.href === item.href
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              active
                ? 'bg-white/8 text-white'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}
