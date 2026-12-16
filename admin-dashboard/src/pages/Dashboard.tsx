import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity, AlertTriangle, ArrowRight, CheckCircle2, Circle, ClipboardList, IdCard, Trash2, Truck, type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { api } from '../api/client'
import type { Alert, CollectionHistory, Dustbin, FillLevelStatus, Summary, User } from '../api/types'
import { DustbinMap } from '../components/MapView'
import {
  Badge, Button, Card, Code, EmptyState, ErrorBox, FillBar, Loading, PageHeader, SimulatedTag, StatCard, statusTone,
} from '../components/ui'
import { fmtAgo, label } from '../lib/format'

export default function Dashboard() {
  const qc = useQueryClient()
  const summary = useQuery({ queryKey: ['summary'], queryFn: async () => (await api.get<Summary>('/reports/summary')).data, refetchInterval: 15000 })
  const latest = useQuery({ queryKey: ['fill-latest'], queryFn: async () => (await api.get<FillLevelStatus[]>('/fill-levels/latest')).data, refetchInterval: 15000 })
  const bins = useQuery({ queryKey: ['dustbins'], queryFn: async () => (await api.get<Dustbin[]>('/dustbins')).data, refetchInterval: 15000 })
  const drivers = useQuery({ queryKey: ['users', 'driver'], queryFn: async () => (await api.get<User[]>('/users?role=driver')).data })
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

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Current state of dustbins, drivers and collections. Refreshes every 15 seconds."
        actions={s.active_dustbins > 0 && (
          <Button variant="secondary" icon={Activity} loading={simulate.isPending} onClick={() => simulate.mutate()}>Simulate 1 hour</Button>
        )}
      />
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
        <StatCard label="Active dustbins" value={s.active_dustbins} hint={`${s.total_dustbins} registered`} icon={Trash2} />
        <StatCard label="Need collection" value={s.full_dustbins} hint={`Fill at ${s.fill_threshold}% or more`} tone={s.full_dustbins ? 'red' : 'gray'} icon={AlertTriangle} />
        <StatCard label="Available drivers" value={<>{s.available_drivers}<span className="text-base font-normal text-slate-400"> / {s.total_drivers}</span></>}
          hint={s.total_drivers ? `${s.busy_drivers} busy · ${s.unavailable_drivers} unavailable` : 'No drivers yet'} tone="green" icon={IdCard} />
        <StatCard label="Open tasks" value={openTasks} hint={openTasks ? `${s.tasks_by_status.pending} waiting for a driver` : 'None open'} icon={ClipboardList} />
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

      {binsWithCoords.length > 0 && (
        <Card className="mt-5" title="Dustbin map" actions={
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <Legend color="bg-brand-600" text="Below 75% of threshold" />
            <Legend color="bg-amber-500" text="Filling" />
            <Legend color="bg-red-600" text="Needs collection" />
          </div>}>
          <DustbinMap bins={bins.data!} threshold={s.fill_threshold} />
        </Card>
      )}

      {hasHistory && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <Card title="Collection tasks · last 14 days">
            <div className="h-60">
              <ResponsiveContainer>
                <LineChart data={days} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                  <CartesianGrid stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="created" name="Created" stroke="#b45309" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="completed" name="Completed" stroke="#047857" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card title="Tasks by status">
            <div className="h-60">
              <ResponsiveContainer>
                <BarChart data={Object.entries(s.tasks_by_status).map(([k, v]) => ({ name: label(k), value: v }))} layout="vertical" margin={{ left: 16 }}>
                  <CartesianGrid stroke="#e2e8f0" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="name" fontSize={12} width={80} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Bar dataKey="value" name="Tasks" fill="#047857" radius={[0, 3, 3, 0]} barSize={16} />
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
