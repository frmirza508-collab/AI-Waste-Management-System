import { useQuery } from '@tanstack/react-query'
import {
  BarChart3, Bell, ClipboardList, IdCard, LayoutGrid, LogOut, Menu, Route, Settings, ShieldAlert, Trash2, Truck,
  UserCog, Users, X, type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'

import { api } from '../api/client'
import { ThemeToggle } from '../lib/theme'
import { useAuth } from '../auth/AuthContext'
import { IconButton } from './ui'

type Item = { to: string; label: string; icon: LucideIcon }
const NAV: { group: string; items: Item[] }[] = [
  { group: 'Overview', items: [{ to: '/', label: 'Dashboard', icon: LayoutGrid }] },
  {
    group: 'Assets',
    items: [
      { to: '/dustbins', label: 'Dustbins', icon: Trash2 },
      { to: '/drivers', label: 'Drivers', icon: IdCard },
      { to: '/vehicles', label: 'Vehicles', icon: Truck },
    ],
  },
  {
    group: 'Operations',
    items: [
      { to: '/tasks', label: 'Collection tasks', icon: ClipboardList },
      { to: '/routes', label: 'Routes', icon: Route },
      { to: '/emergencies', label: 'Emergencies', icon: ShieldAlert },
      { to: '/reports', label: 'Reports', icon: BarChart3 },
    ],
  },
  {
    group: 'Administration',
    items: [
      { to: '/users', label: 'Accounts', icon: Users },
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
]

function initials(name?: string) {
  return (name ?? '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()
}

export default function Layout() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const unread = useQuery({
    queryKey: ['unread-count'],
    queryFn: async () => (await api.get<{ unread: number }>('/notifications/unread-count')).data.unread,
    refetchInterval: 15000,
  })
  const current = NAV.flatMap((g) => g.items).find((i) => (i.to === '/' ? location.pathname === '/' : location.pathname.startsWith(i.to)))

  return (
    <div className="min-h-screen lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>

      {/* sidebar (drawer on small screens) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-night-950 text-brand-100/75 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Main navigation"
      >
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <Link to="/" className="flex items-center gap-2.5" onClick={() => setOpen(false)}>
            <span className="flex size-8 items-center justify-center rounded-lg bg-sun-400">
              <Trash2 className="size-4 text-night-950" aria-hidden />
            </span>
            <span className="leading-tight">
              <span className="block font-display text-[15px] font-bold text-white">Zero Touch</span>
              <span className="block text-[11px] text-brand-200/60">Waste operations</span>
            </span>
          </Link>
          <IconButton icon={X} label="Close menu" onClick={() => setOpen(false)} className="text-brand-200/60 hover:bg-white/10 hover:text-white lg:hidden" />
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3">
          {NAV.map((g) => (
            <div key={g.group} className="mb-4">
              <div className="px-2.5 pb-1.5 text-[12px] font-medium text-brand-200/45">{g.group}</div>
              <ul className="space-y-px">
                {g.items.map((n) => (
                  <li key={n.to}>
                    <NavLink
                      to={n.to}
                      end={n.to === '/'}
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        `group relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] transition-colors ${isActive ? 'bg-white/[.09] font-medium text-white' : 'hover:bg-white/[.05] hover:text-white'}`}
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-sun-400" aria-hidden />}
                          <n.icon className={`size-4 ${isActive ? 'text-sun-400' : 'text-brand-200/50 group-hover:text-brand-100'}`} aria-hidden />
                          <span className="flex-1">{n.label}</span>
                          {n.to === '/notifications' && !!unread.data && (
                            <span className="num rounded bg-red-600 px-1.5 text-[11px] font-medium text-white">{unread.data}</span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 p-2">
          <NavLink
            to="/profile"
            onClick={() => setOpen(false)}
            className={({ isActive }) => `flex items-center gap-2.5 rounded-md p-2 transition-colors ${isActive ? 'bg-white/10' : 'hover:bg-white/5'}`}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sun-400 text-xs font-semibold text-night-950">{initials(user?.name)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium text-white">{user?.name}</span>
              <span className="block truncate text-[11px] text-brand-200/55">{user?.email}</span>
            </span>
            <UserCog className="size-4 text-brand-200/50" aria-hidden />
          </NavLink>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-night-950/60 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-white/85 px-4 backdrop-blur-md md:px-6">
          <IconButton icon={Menu} label="Open menu" onClick={() => setOpen(true)} className="-ml-2 lg:hidden" />
          <div className="min-w-0 flex-1 truncate text-sm">
            <span className="hidden text-slate-500 sm:inline">AI-Based Zero Touched Management System</span>
            {current && <><span className="mx-2 hidden text-slate-300 sm:inline">/</span><span className="font-medium text-slate-900">{current.label}</span></>}
          </div>
          <ThemeToggle className="text-slate-600 hover:bg-slate-100 hover:text-slate-900" />
          <Link
            to="/notifications"
            aria-label={unread.data ? `Notifications, ${unread.data} unread` : 'Notifications'}
            className="relative inline-flex size-9 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <Bell className="size-[18px]" aria-hidden />
            {!!unread.data && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-red-600 ring-2 ring-white" aria-hidden />}
          </Link>
          <button
            onClick={logout}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <LogOut className="size-4" aria-hidden /> <span className="hidden sm:inline">Log out</span>
          </button>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 p-4 md:p-6">
          <div key={location.pathname} className="animate-page"><Outlet /></div>
        </main>
      </div>
    </div>
  )
}
