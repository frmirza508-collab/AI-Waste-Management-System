import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'

import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'

const NAV = [
  { to: '/', label: 'Dashboard', icon: '▦' },
  { to: '/dustbins', label: 'Dustbins', icon: '🗑' },
  { to: '/tasks', label: 'Tasks', icon: '✓' },
  { to: '/routes', label: 'Routes', icon: '⇢' },
  { to: '/emergencies', label: 'Emergencies', icon: '⚠' },
  { to: '/drivers', label: 'Drivers', icon: '👤' },
  { to: '/vehicles', label: 'Vehicles', icon: '🚚' },
  { to: '/users', label: 'Accounts', icon: '🔑' },
  { to: '/notifications', label: 'Notifications', icon: '🔔' },
  { to: '/reports', label: 'Reports', icon: '📊' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
]

export default function Layout() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const unread = useQuery({
    queryKey: ['unread-count'],
    queryFn: async () => (await api.get<{ unread: number }>('/notifications/unread-count')).data.unread,
    refetchInterval: 15000,
  })

  return (
    <div className="min-h-screen lg:flex">
      {/* sidebar (slides in on mobile) */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-60 transform bg-slate-900 text-slate-200 transition lg:static lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="px-5 py-5">
          <div className="text-lg font-bold text-white">♻ Zero Touch</div>
          <div className="text-xs text-slate-400">Waste Management Admin</div>
        </div>
        <nav className="space-y-0.5 px-3">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${isActive ? 'bg-emerald-600 text-white' : 'hover:bg-slate-800'}`}
            >
              <span className="w-5 text-center">{n.icon}</span>
              <span className="flex-1">{n.label}</span>
              {n.to === '/notifications' && !!unread.data && (
                <span className="rounded-full bg-red-500 px-1.5 text-xs text-white">{unread.data}</span>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur">
          <button className="rounded-lg px-2 py-1 text-xl lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">☰</button>
          <div className="hidden text-sm text-slate-500 lg:block">AI-Based Zero Touched Management System</div>
          <div className="flex items-center gap-4">
            <NavLink to="/notifications" className="relative text-lg" aria-label="Notifications">
              🔔
              {!!unread.data && (
                <span className="absolute -right-2 -top-1 rounded-full bg-red-500 px-1 text-[10px] text-white">{unread.data}</span>
              )}
            </NavLink>
            <div className="text-right text-sm">
              <div className="font-medium text-slate-800">{user?.name}</div>
              <div className="text-xs text-slate-400">{user?.email}</div>
            </div>
            <button onClick={logout} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">
              Logout
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
