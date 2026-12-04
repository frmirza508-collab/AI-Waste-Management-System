import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { api } from '../api/client'
import type { Alert, CollectionHistory, Dustbin, FillBucket, Summary } from '../api/types'
import { DustbinMap } from '../components/MapView'
import { Badge, Button, Card, ErrorBox, Loading, PageHeader, StatCard, statusTone } from '../components/ui'
import { fmtAgo, label } from '../lib/format'

const STATUS_COLORS: Record<string, string> = {
  pending: '#f59e0b', assigned: '#0ea5e9', in_progress: '#8b5cf6', completed: '#10b981', cancelled: '#94a3b8',
}

export default function Dashboard() {
  const qc = useQueryClient()
  const summary = useQuery({ queryKey: ['summary'], queryFn: async () => (await api.get<Summary>('/reports/summary')).data, refetchInterval: 15000 })
  const bins = useQuery({ queryKey: ['dustbins'], queryFn: async () => (await api.get<Dustbin[]>('/dustbins')).data, refetchInterval: 15000 })
  const history = useQuery({ queryKey: ['history', 14], queryFn: async () => (await api.get<CollectionHistory>('/reports/collection-history?days=14')).data })
  const buckets = useQuery({ queryKey: ['fill-dist'], queryFn: async () => (await api.get<FillBucket[]>('/reports/fill-distribution')).data, refetchInterval: 15000 })
  const alerts = useQuery({ queryKey: ['notifications', 'recent'], queryFn: async () => (await api.get<Alert[]>('/notifications?limit=6')).data, refetchInterval: 15000 })

  const simulate = useMutation({
    mutationFn: () => api.post('/fill-levels/simulate', { hours: 1 }),
    onSuccess: () => qc.invalidateQueries(),
  })

  if (summary.isLoading) return <Loading />
  if (summary.error) return <ErrorBox error={summary.error} />
  const s = summary.data!
  const openTasks = s.tasks_by_status.pending + s.tasks_by_status.assigned + s.tasks_by_status.in_progress
  const statusData = Object.entries(s.tasks_by_status).map(([k, v]) => ({ name: label(k), key: k, value: v })).filter((d) => d.value > 0)

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Live overview. Fill levels are simulated (no IoT sensors)."
        actions={<Button onClick={() => simulate.mutate()} disabled={simulate.isPending}>{simulate.isPending ? 'Simulating...' : '▶ Simulate 1 hour'}</Button>}
      />
      <ErrorBox error={simulate.error} />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Dustbins" value={s.total_dustbins} hint={`${s.active_dustbins} active`} tone="blue" />
        <StatCard label="Need collection" value={s.full_dustbins} hint={`fill ≥ ${s.fill_threshold}%`} tone={s.full_dustbins ? 'red' : 'green'} />
        <StatCard label="Average fill" value={`${s.average_fill}%`} tone="yellow" />
        <StatCard label="Available drivers" value={`${s.available_drivers}/${s.total_drivers}`} hint={`${s.busy_drivers} busy, ${s.unavailable_drivers} unavailable`} tone="green" />
        <StatCard label="Open tasks" value={openTasks} hint={`${s.tasks_by_status.pending} waiting for a driver`} tone="purple" />
        <StatCard label="Open emergencies" value={s.open_emergencies} tone={s.open_emergencies ? 'red' : 'gray'} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Live dustbin map" className="xl:col-span-2" actions={
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span><span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" /> OK</span>
            <span><span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-400" /> Filling</span>
            <span><span className="inline-block h-2.5 w-2.5 rounded-full bg-red-600" /> Full</span>
          </div>}>
          {bins.data ? <DustbinMap bins={bins.data} threshold={s.fill_threshold} /> : <Loading />}
        </Card>
        <Card title="Latest notifications" actions={<Link to="/notifications" className="text-sm text-emerald-700 hover:underline">View all</Link>}>
          <ul className="space-y-3">
            {alerts.data?.map((a) => (
              <li key={a.id} className="flex gap-2 text-sm">
                <Badge tone={statusTone[a.severity]}>{a.type}</Badge>
                <div className="min-w-0">
                  <div className={`truncate ${a.is_read ? 'text-slate-500' : 'font-medium text-slate-800'}`}>{a.title}</div>
                  <div className="text-xs text-slate-400">{fmtAgo(a.created_at)}</div>
                </div>
              </li>
            ))}
            {alerts.data?.length === 0 && <li className="text-sm text-slate-400">No notifications yet.</li>}
          </ul>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Collections - last 14 days">
          <div className="h-64">
            <ResponsiveContainer>
              <LineChart data={history.data?.days ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} fontSize={11} />
                <YAxis allowDecimals={false} fontSize={11} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="created" stroke="#f59e0b" strokeWidth={2} />
                <Line type="monotone" dataKey="completed" stroke="#10b981" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Tasks by status">
          <div className="h-64">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={2}>
                  {statusData.map((d) => <Cell key={d.key} fill={STATUS_COLORS[d.key]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Fill level distribution">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={buckets.data ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="range" fontSize={11} />
                <YAxis allowDecimals={false} fontSize={11} />
                <Tooltip />
                <Bar dataKey="count" name="Dustbins" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </>
  )
}
