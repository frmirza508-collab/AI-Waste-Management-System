import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { api } from '../api/client'
import type { SystemSettings } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { MAP_PROVIDER } from '../components/MapView'
import { Badge, Button, Card, ErrorBox, Field, inputCls, Loading, PageHeader } from '../components/ui'
import { fmtDateTime } from '../lib/format'

export default function Settings() {
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-6 xl:grid-cols-2">
        <SystemSettingsCard />
        <div className="space-y-6">
          <MapsCard />
          <ProfileCard />
          <PasswordCard />
        </div>
      </div>
    </>
  )
}

function Saved({ show }: { show: boolean }) {
  return show ? <span className="text-sm text-emerald-700">✓ Saved</span> : null
}

function SystemSettingsCard() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['settings'], queryFn: async () => (await api.get<SystemSettings>('/settings')).data })
  const [f, setF] = useState<Record<string, string>>({})
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    if (!q.data) return
    const d = q.data
    setF({
      fill_threshold: String(d.fill_threshold), simulator_hours_per_tick: String(d.simulator_hours_per_tick),
      simulator_interval_seconds: String(d.simulator_interval_seconds), depot_latitude: String(d.depot_latitude), depot_longitude: String(d.depot_longitude),
    })
    setEnabled(d.simulator_enabled)
  }, [q.data])
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = useMutation({
    mutationFn: () => api.put('/settings', {
      fill_threshold: Number(f.fill_threshold), simulator_enabled: enabled, simulator_hours_per_tick: Number(f.simulator_hours_per_tick),
      simulator_interval_seconds: Number(f.simulator_interval_seconds), depot_latitude: Number(f.depot_latitude), depot_longitude: Number(f.depot_longitude),
    }),
    onSuccess: () => qc.invalidateQueries(),
  })

  if (q.isLoading) return <Card title="System settings"><Loading /></Card>
  if (q.error) return <ErrorBox error={q.error} />
  return (
    <Card title="System settings">
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <Field label={`Fill threshold: ${f.fill_threshold}%`} hint="A dustbin at or above this level gets an alert and a collection task.">
            <input type="range" min="10" max="100" value={f.fill_threshold ?? 80} onChange={set('fill_threshold')} className="w-full" />
          </Field>
        </div>
        <div className="col-span-2 rounded-lg border border-slate-200 p-3">
          <label className="flex items-center gap-3 text-sm font-medium text-slate-700">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4" />
            Background fill-level simulator running
          </label>
          <p className="mt-1 text-xs text-slate-500">There are no IoT sensors. When on, every interval each active bin grows by its accumulation rate × simulated hours.</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Field label="Real seconds between ticks"><input className={inputCls} type="number" min="5" max="3600" value={f.simulator_interval_seconds ?? ''} onChange={set('simulator_interval_seconds')} /></Field>
            <Field label="Simulated hours per tick"><input className={inputCls} type="number" step="0.1" min="0.1" max="24" value={f.simulator_hours_per_tick ?? ''} onChange={set('simulator_hours_per_tick')} /></Field>
          </div>
        </div>
        <Field label="Depot latitude" hint="Start point for drivers without a GPS position"><input className={inputCls} type="number" step="any" value={f.depot_latitude ?? ''} onChange={set('depot_latitude')} /></Field>
        <Field label="Depot longitude"><input className={inputCls} type="number" step="any" value={f.depot_longitude ?? ''} onChange={set('depot_longitude')} /></Field>
        <div className="col-span-2"><ErrorBox error={save.error} /></div>
        <div className="col-span-2 flex items-center justify-between">
          <span className="text-xs text-slate-400">Last updated {fmtDateTime(q.data?.updated_at)}</span>
          <div className="flex items-center gap-3"><Saved show={save.isSuccess} /><Button type="submit" disabled={save.isPending}>Save settings</Button></div>
        </div>
      </form>
    </Card>
  )
}

/** Read-only: which map services are switched on (keys live in the .env files, never in the database). */
function MapsCard() {
  const q = useQuery({ queryKey: ['settings'], queryFn: async () => (await api.get<SystemSettings>('/settings')).data })
  const backendGoogle = q.data?.google_maps_enabled
  return (
    <Card title="Google Maps">
      <ul className="space-y-2 text-sm text-slate-700">
        <li className="flex items-center justify-between gap-3">
          <span>Dashboard maps</span>
          <Badge tone={MAP_PROVIDER === 'Google Maps' ? 'green' : 'gray'}>{MAP_PROVIDER}</Badge>
        </li>
        <li className="flex items-center justify-between gap-3">
          <span>Route distances and road path</span>
          <Badge tone={backendGoogle ? 'green' : 'gray'}>{backendGoogle ? 'Google Routes API' : 'Haversine (straight line)'}</Badge>
        </li>
        <li className="flex items-center justify-between gap-3">
          <span>"Open in Google Maps" navigation links</span>
          <Badge tone="green">Always on (no key needed)</Badge>
        </li>
      </ul>
      <p className="mt-3 text-xs text-slate-500">
        To switch on: put a browser key in <code>admin-dashboard/.env</code> (VITE_GOOGLE_MAPS_API_KEY, Maps JavaScript API) and a
        server key in <code>backend/.env</code> (GOOGLE_MAPS_API_KEY, Routes API), then restart both.
      </p>
    </Card>
  )
}

function ProfileCard() {
  const { user, refreshUser } = useAuth()
  const [f, setF] = useState({ name: user?.name ?? '', email: user?.email ?? '', phone: user?.phone ?? '' })
  const save = useMutation({ mutationFn: () => api.patch('/users/me', { ...f, phone: f.phone || null }), onSuccess: () => refreshUser() })
  return (
    <Card title="My profile">
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-3">
        <Field label="Name"><input className={inputCls} required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email"><input className={inputCls} type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Phone"><input className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <ErrorBox error={save.error} />
        <div className="flex items-center justify-end gap-3"><Saved show={save.isSuccess} /><Button type="submit" disabled={save.isPending}>Update profile</Button></div>
      </form>
    </Card>
  )
}

function PasswordCard() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const save = useMutation({
    mutationFn: () => api.post('/auth/change-password', { current_password: current, new_password: next }),
    onSuccess: () => { setCurrent(''); setNext('') },
  })
  return (
    <Card title="Change password">
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-3">
        <Field label="Current password"><input className={inputCls} type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
        <Field label="New password" hint="Min 8 chars, upper + lower case and a digit."><input className={inputCls} type="password" required value={next} onChange={(e) => setNext(e.target.value)} /></Field>
        <ErrorBox error={save.error} />
        <div className="flex items-center justify-end gap-3"><Saved show={save.isSuccess} /><Button type="submit" disabled={save.isPending}>Change password</Button></div>
      </form>
    </Card>
  )
}
