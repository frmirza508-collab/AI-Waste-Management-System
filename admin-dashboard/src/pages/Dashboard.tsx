import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity, AlertTriangle, ArrowRight, CheckCircle2, Circle, ClipboardList, IdCard, Trash2, Truck, type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { api } from '../api/client'
import type { Alert, CollectionHistory, Driver, Dustbin, FillLevelStatus, Summary, User } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Bins3D } from '../components/Bins3D'
import { CityScene } from '../components/CityScene'
import { driverIsLive, LiveMap, MAP_PROVIDER } from '../components/MapView'
import {
  Badge, Button, Card, Code, EmptyState, ErrorBox, FillBar, Loading, PageHeader, SimulatedTag, StatCard, statusTone,
} from '../components/ui'
import { fmtAgo, label } from '../lib/format'

export default function Dashboard() {
  const qc = useQueryClient()
  const { user } = useAuth()
  const summary = useQuery({ queryKey: ['summary'], queryFn: async () => (await api.get<Summary>('/reports/summary')).data, refetchInterval: 15000 })
  const latest = useQuery({ queryKey: ['fill-latest'], queryFn: async () => (await api.get<FillLevelStatus[]>('/fill-levels/latest')).data, refetchInterval: 15000 })
  const bins = useQuery({ queryKey: ['dustbins'], queryFn: async () => (await api.get<Dustbin[]>('/dustbins')).data, refetchInterval: 15000 })
  const drivers = useQuery({ queryKey: ['users', 'driver'], queryFn: async () => (await api.get<User[]>('/users?role=driver')).data })
  // driver profiles with the last GPS position their app sent (every 30 s while on duty)
  const fleet = useQuery({ queryKey: ['drivers', 'live'], queryFn: async () => (await api.get<Driver[]>('/drivers')).data, refetchInterval: 15000 })
  const history = useQuery({ queryKey: ['history', 14], queryFn: async () => (await api.get<CollectionHistory>('/reports/collection-history?days=14')).data })
  const alerts = useQuery({ queryKey: ['notifications', 'recent'], queryFn: async () => (await api.get<Alert[]>('/notifications?limit=6')).data, refetchInterval: 15000 })

  const simulate = useMutation({ mutationFn: () => api.post('/fill-levels/simulate', { hours: 1 }), onSuccess: () => qc.invalidateQueries() })

  if (summary.isLoading) return <><PageHeader title="Dashboard" /><Card flush><Loading rows={6} /></Card></>
  if (summary.error) return <><PageHeader title="Dashboard" /><ErrorBox error={summary.error} onRetry={() => summary.refetch()} /></>
  const s = summary.data!
  const openTasks = s.tasks_by_status.pending + s.tasks_by_status.assigned + s.tasks_by_status.in_progress
  const setupDone = s.total_dustbins > 0 && s.total_vehicles > 0 && s.total_drivers > 0 && (drivers.data?.length ?? 0) > 0
  const sorted = [...(latest.data ?? [])].sort((a, b) => b.fill_percentage - a.fill_percentage)
  const days = history.data?.days ?? []
  const hasHistory = days.some((d) => d.created || d.completed)
  const binsWithCoords = bins.data?.filter((b) => b.latitude != null && b.longitude != null) ?? []
  const fleetList = fleet.data ?? []
  const located = fleetList.filter((d) => d.last_latitude != null && d.last_longitude != null)
  const liveCount = located.filter(driverIsLive).length
  const notSharing = fleetList.filter((d) => d.last_latitude == null || d.last_longitude == null)

  return (
    <>
      <section className="relative mb-5 grid overflow-hidden rounded-xl bg-night-950 text-white md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <div className="relative z-10 flex flex-col justify-center gap-4 p-6 md:p-8">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight md:text-[34px]">{greeting()}, {user?.name?.split(' ')[0] ?? 'admin'}</h1>
            <p className="mt-2 max-w-md text-[15px] leading-relaxed text-brand-100/80">{headline(s, openTasks)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {s.active_dustbins > 0 ? (
              <button onClick={() => simulate.mutate()} disabled={simulate.isPending}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md bg-sun-400 px-4 text-sm font-semibold text-night-950 transition-[background-color,transform] hover:bg-sun-300 active:scale-[.97] disabled:opacity-60">
                <Activity className={`size-4 ${simulate.isPending ? 'animate-pulse' : ''}`} aria-hidden /> Simulate 1 hour
              </button>
            ) : (
              <Link to="/dustbins" className="inline-flex h-10 items-center gap-2 rounded-md bg-sun-400 px-4 text-sm font-semibold text-night-950 hover:bg-sun-300">
                <Trash2 className="size-4" aria-hidden /> Add the first dustbin
              </Link>
            )}
            <Link to="/routes" className="inline-flex h-10 items-center gap-2 rounded-md border border-white/20 px-4 text-sm font-medium text-white hover:bg-white/10">
              Open routes <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <p className="text-xs text-brand-200/60">Fill levels are simulated. Refreshes every 15 seconds.</p>
        </div>
        <CityScene mode="data" className="h-52 w-full md:h-full md:min-h-64"
          bins={sorted.slice(0, 5).map((b) => ({ code: b.code, fill: b.fill_percentage, threshold: b.threshold }))} />
      </section>
      <ErrorBox error={simulate.error} />

      {!setupDone && (
        <Card className="mb-5" title="Set up the system">
          <p className="mb-3 text-sm text-slate-600">Nothing is pre-loaded. Add your real assets to start monitoring.</p>
          <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <SetupStep done={s.total_dustbins > 0} to="/dustbins" icon={Trash2} title="Add dustbins" text={s.total_dustbins ? `${s.total_dustbins} added` : 'Location, capacity, accumulation rate'} />
            <SetupStep done={s.total_vehicles > 0} to="/vehicles" icon={Truck} title="Add vehicles" text={s.total_vehicles ? `${s.total_vehicles} added` : 'Plate and capacity'} />
            <SetupStep done={s.total_drivers > 0} to="/drivers" icon={IdCard} title="Add drivers" text={s.total_drivers ? `${s.total_drivers} added` : 'Profile and vehicle'} />
            <SetupStep done={(drivers.data?.length ?? 0) > 0} to="/drivers" icon={CheckCircle2} title="Create driver logins" text={drivers.data?.length ? `${drivers.data.length} created` : 'For the driver app'} />
          </ol>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Active dustbins" value={<CountUp to={s.active_dustbins} />} hint={`${s.total_dustbins} registered`} icon={Trash2} />
        <StatCard label="Need collection" value={<CountUp to={s.full_dustbins} />} hint={`Fill at ${s.fill_threshold}% or more`} tone={s.full_dustbins ? 'red' : 'gray'} icon={AlertTriangle} />
        <StatCard label="Available drivers" value={<><CountUp to={s.available_drivers} /><span className="text-base font-normal text-slate-400"> / {s.total_drivers}</span></>}
          hint={s.total_drivers ? `${s.busy_drivers} busy · ${s.unavailable_drivers} unavailable` : 'No drivers yet'} tone="green" icon={IdCard} />
        <StatCard label="Open tasks" value={<CountUp to={openTasks} />} hint={openTasks ? `${s.tasks_by_status.pending} waiting for a driver` : 'None open'} icon={ClipboardList} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card flush title={<div className="flex items-center gap-2"><h2 className="text-sm font-semibold text-slate-900">Fill levels</h2><SimulatedTag /></div>}
          actions={sorted.length > 0 && <Link to="/dustbins" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:underline">All dustbins <ArrowRight className="size-3.5" aria-hidden /></Link>}>
          {latest.isLoading ? <Loading /> : latest.error ? <div className="p-4"><ErrorBox error={latest.error} onRetry={() => latest.refetch()} /></div>
            : !sorted.length ? (
              <EmptyState icon={Trash2} title="No active dustbins yet. Add the first one"
                text="Fill levels appear here once a dustbin exists and the simulator has run."
                action={<Link to="/dustbins"><Button>Go to Dustbins</Button></Link>} />
            ) : (
              <ul className="divide-y divide-slate-100">
                {sorted.slice(0, 8).map((b) => (
                  <li key={b.dustbin_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
                    <div className="w-24 shrink-0"><Code>{b.code}</Code></div>
                    <div className="min-w-0 flex-1 truncate text-[13px] text-slate-700">{b.location}</div>
                    <FillBar value={b.fill_percentage} threshold={b.threshold} />
                    <div className="w-32 text-right">
                      {b.needs_collection ? <Badge tone="red">Needs collection</Badge>
                        : <span className="text-xs text-slate-500">{b.last_reading_at ? fmtAgo(b.last_reading_at) : 'No reading'}</span>}
                    </div>
                  </li>
                ))}
                {sorted.length > 8 && <li className="px-4 py-2.5 text-[13px] text-slate-500">and {sorted.length - 8} more</li>}
              </ul>
            )}
        </Card>

        <Card flush title="Latest notifications" actions={!!alerts.data?.length && <Link to="/notifications" className="text-[13px] font-medium text-brand-700 hover:underline">View all</Link>}>
          {alerts.isLoading ? <Loading rows={3} /> : alerts.error ? <div className="p-4"><ErrorBox error={alerts.error} /></div>
            : !alerts.data?.length ? <EmptyState title="No notifications yet" text="Alerts appear when a dustbin reaches the threshold or a driver reports a problem." /> : (
              <ul className="divide-y divide-slate-100">
                {alerts.data.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 px-4 py-2.5">
                    <Badge tone={statusTone[a.severity]}>{label(a.type)}</Badge>
                    <div className="min-w-0 flex-1">
                      <div className={`truncate text-[13px] ${a.is_read ? 'text-slate-600' : 'font-medium text-slate-900'}`}>{a.title}</div>
                      <div className="text-xs text-slate-500">{fmtAgo(a.created_at)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
        </Card>
      </div>

      {sorted.length > 0 && (
        <Card className="mt-5" title={<div className="flex items-center gap-2"><h2 className="text-sm font-semibold text-slate-900">3D fill view</h2><SimulatedTag /></div>}
          actions={<span className="hidden text-xs text-slate-500 sm:inline">Height of the coloured block is the fill level</span>}>
          <Bins3D bins={sorted.map((b) => ({ id: b.dustbin_id, code: b.code, location: b.location, fill: b.fill_percentage, threshold: b.threshold }))} />
        </Card>
      )}

      {(binsWithCoords.length > 0 || fleetList.length > 0) && (
        <Card className="mt-5" title="Live map: dustbins and drivers" actions={
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <Legend color="bg-brand-600" text="Bin below 75% of threshold" />
            <Legend color="bg-amber-500" text="Filling" />
            <Legend color="bg-red-600" text="Needs collection" />
            <Legend color="bg-yellow-500" text="Driver (live)" />
            <Legend color="bg-slate-400" text="Driver (no update for 10+ min)" />
          </div>}>
          <LiveMap bins={bins.data ?? []} drivers={located} threshold={s.fill_threshold} />
          <p className="mt-3 text-xs text-slate-500">
            {located.length === 0
              ? 'No driver has shared a location yet. The driver app sends it every 30 seconds while the driver is on duty.'
              : `${liveCount} of ${located.length} drivers on the map sent their location in the last 10 minutes. Refreshes every 15 seconds.`}
            {notSharing.length > 0 && ` Not sharing a location yet: ${notSharing.map((d) => d.name).join(', ')}.`}
            {` Map: ${MAP_PROVIDER}.`}
          </p>
        </Card>
      )}

      {hasHistory && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <Card title="Collection tasks · last 14 days">
            <div className="h-60">
              <ResponsiveContainer>
                <LineChart data={days} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                  <CartesianGrid stroke="var(--color-line)" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="created" name="Created" stroke="#b45309" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="completed" name="Completed" stroke="#1d4ed8" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card title="Tasks by status">
            <div className="h-60">
              <ResponsiveContainer>
                <BarChart data={Object.entries(s.tasks_by_status).map(([k, v]) => ({ name: label(k), value: v }))} layout="vertical" margin={{ left: 16 }}>
                  <CartesianGrid stroke="var(--color-line)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="name" fontSize={12} width={80} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Bar dataKey="value" name="Tasks" fill="#1d4ed8" radius={[0, 3, 3, 0]} barSize={16} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}
    </>
  )
}

function Legend({ color, text }: { color: string; text: string }) {
  return <span className="inline-flex items-center gap-1.5"><span className={`size-2 rounded-full ${color}`} aria-hidden />{text}</span>
}

function SetupStep({ done, to, icon: Icon, title, text }: { done: boolean; to: string; icon: LucideIcon; title: string; text: string }) {
  return (
    <li>
      <Link to={to} className={`flex h-full items-start gap-3 rounded-md border p-3 transition-colors ${done ? 'border-brand-200 bg-brand-50/60' : 'border-line hover:border-slate-400 hover:bg-slate-50'}`}>
        {done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden /> : <Circle className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />}
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-[13px] font-medium text-slate-900"><Icon className="size-3.5 text-slate-500" aria-hidden />{title}</span>
          <span className="mt-0.5 block text-xs text-slate-600">{text}</span>
        </span>
      </Link>
    </li>
  )
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** One sentence that says what needs attention, built only from the live summary. */
function headline(s: Summary, openTasks: number) {
  if (!s.total_dustbins) return 'No dustbins yet. Add the first one and the simulator will start filling it from its accumulation rate.'
  const parts = [
    s.full_dustbins ? `${s.full_dustbins} of ${s.active_dustbins} active dustbins need collection` : `All ${s.active_dustbins} active dustbins are below the ${s.fill_threshold}% threshold`,
    openTasks ? `${openTasks} task${openTasks === 1 ? ' is' : 's are'} open` : 'no tasks are open',
    `${s.available_drivers} driver${s.available_drivers === 1 ? '' : 's'} on duty`,
  ]
  return parts.join(', ') + '.'
}

/** Counts up from 0 on first render, then from the previous value when the live number changes. */
function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(0)
  const prev = useRef(0)
  useEffect(() => {
    const from = prev.current
    prev.current = to
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(to); return }
    let raf = 0
    const start = performance.now()
    const step = (t: number) => {
      const k = Math.min((t - start) / 900, 1)
      setN(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return <>{n}</>
}
