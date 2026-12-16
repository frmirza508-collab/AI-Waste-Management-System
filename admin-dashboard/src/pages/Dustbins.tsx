import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, Map as MapIcon, Pencil, Plus, Power, PowerOff, Rows3, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { api } from '../api/client'
import { AREA_TYPES, type Dustbin, type FillForecast, type Reading, type SystemSettings } from '../api/types'
import { AppMap, DustbinMap, LAHORE } from '../components/MapView'
import {
  Badge, Button, Card, Code, EmptyState, ErrorBox, Field, FillBar, FormActions, IconButton, inputCls, Loading, Modal,
  PageHeader, SearchInput, Segmented, SimulatedTag, statusTone, Table, td, Toolbar, tr,
} from '../components/ui'
import { fmtDateTime, label } from '../lib/format'

type Form = {
  code: string; location: string; latitude: string; longitude: string; capacity_litres: string
  waste_type: string; accumulation_rate: string; area_type: string
}
const emptyForm: Form = { code: '', location: '', latitude: '', longitude: '', capacity_litres: '120', waste_type: 'General waste', accumulation_rate: '2', area_type: 'residential' }
const num = (v: string) => (v.trim() === '' ? null : Number(v))

export default function Dustbins() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [onlyFull, setOnlyFull] = useState(false)
  const [view, setView] = useState<'table' | 'map'>('table')
  const [editing, setEditing] = useState<Dustbin | 'new' | null>(null)
  const [readingsFor, setReadingsFor] = useState<Dustbin | null>(null)

  const params = new URLSearchParams()
  if (search) params.set('search', search)
  if (status) params.set('status', status)
  if (onlyFull) params.set('needs_collection', 'true')
  const filtered = !!(search || status || onlyFull)
  const bins = useQuery({ queryKey: ['dustbins', params.toString()], queryFn: async () => (await api.get<Dustbin[]>(`/dustbins?${params}`)).data })
  const settings = useQuery({ queryKey: ['settings'], queryFn: async () => (await api.get<SystemSettings>('/settings')).data })
  const threshold = settings.data?.fill_threshold ?? 80
  // fill forecast (later-sprint model); the column only shows when the backend returns a forecast
  const forecast = useQuery({
    queryKey: ['dustbins', 'forecast'], enabled: !!bins.data?.length, retry: false,
    queryFn: async () => (await api.get<FillForecast>('/fill-levels/forecast')).data,
  })
  const forecastOf = (id: number) => forecast.data?.items.find((i) => i.dustbin_id === id)

  const refresh = () => qc.invalidateQueries()
  const action = useMutation({
    mutationFn: ({ b, op }: { b: Dustbin; op: 'activate' | 'deactivate' | 'delete' }) =>
      op === 'delete' ? api.delete(`/dustbins/${b.id}`) : api.post(`/dustbins/${b.id}/${op}`),
    onSuccess: refresh,
  })
  const simulate = useMutation({ mutationFn: () => api.post('/fill-levels/simulate', { hours: 1 }), onSuccess: refresh })

  const total = bins.data?.length ?? 0
  const full = bins.data?.filter((b) => b.needs_collection).length ?? 0
  const hasBins = total > 0 || filtered

  return (
    <>
      <PageHeader
        title="Dustbins"
        subtitle={<>Fill levels are <strong className="font-medium text-slate-800">simulated</strong> from each dustbin's accumulation rate. A dustbin needs collection at {threshold}% or more.</>}
        actions={<>
          {hasBins && (
            <Button variant="secondary" icon={Activity} onClick={() => simulate.mutate()} loading={simulate.isPending}
              title="Advance the simulator by one hour for every active dustbin">
              Simulate 1 hour
            </Button>
          )}
          <Button icon={Plus} onClick={() => setEditing('new')}>Add dustbin</Button>
        </>}
      />
      <ErrorBox error={action.error || simulate.error} />

      <Card flush>
        {hasBins && (
          <Toolbar>
            <SearchInput label="Search code or location" className="w-full sm:w-64" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select aria-label="Filter by status" className={`${inputCls} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
            </select>
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-slate-300 px-3 text-sm text-slate-700 hover:bg-slate-50">
              <input type="checkbox" className="size-4 accent-brand-700" checked={onlyFull} onChange={(e) => setOnlyFull(e.target.checked)} />
              Needs collection
            </label>
            <div className="ml-auto flex items-center gap-3">
              {bins.data && <span className="num text-[13px] text-slate-600">{total} shown{full ? ` · ${full} need collection` : ''}</span>}
              <Segmented label="View" value={view} onChange={setView}
                options={[{ value: 'table', label: 'Table', icon: Rows3 }, { value: 'map', label: 'Map', icon: MapIcon }]} />
            </div>
          </Toolbar>
        )}

        {bins.isLoading ? <Loading text="Loading dustbins" rows={5} />
          : bins.error ? <div className="p-4"><ErrorBox error={bins.error} onRetry={() => bins.refetch()} /></div>
          : !total ? (
            filtered
              ? <EmptyState title="No dustbins match these filters" text="Clear the search or filters to see every dustbin." />
              : <EmptyState icon={Trash2} title="No dustbins yet. Add the first one"
                  text="Register a dustbin with its location, capacity and accumulation rate. The simulator then fills it over time."
                  action={<Button icon={Plus} onClick={() => setEditing('new')}>Add dustbin</Button>} />
          ) : view === 'map' ? (
            <div className="p-4"><DustbinMap bins={bins.data!} threshold={threshold} height={520} /></div>
          ) : (
            <Table caption="Dustbins" head={['Code', 'Location', <span key="f" className="inline-flex items-center gap-1.5">Fill level <SimulatedTag /></span>,
              ...(forecast.data ? ['Forecast'] : []), 'Rate', 'Capacity', 'Status', <span key="a" className="sr-only">Actions</span>]}>
              {bins.data!.map((b) => (
                <tr key={b.id} className={tr}>
                  <td className={td}>
                    <Code>{b.code}</Code>
                    {b.device_id && <div className="mt-1"><Badge tone="blue" dot>Sensor</Badge></div>}
                  </td>
                  <td className={`${td} max-w-64`}>
                    <div className="truncate">{b.location}</div>
                    <div className="text-xs text-slate-500">{b.waste_type} · {label(b.area_type ?? 'residential')}</div>
                  </td>
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <FillBar value={b.fill_percentage} threshold={threshold} />
                      {b.needs_collection && <Badge tone="red">Needs collection</Badge>}
                    </div>
                  </td>
                  {forecast.data && <td className={td}><ForecastCell item={forecastOf(b.id)} /></td>}
                  <td className={`${td} num font-mono text-xs`}>{b.device_id ? <span className="font-sans text-slate-500" title={`Device ${b.device_id}`}>Live sensor</span> : `${b.accumulation_rate}%/h`}</td>
                  <td className={`${td} num`}>{b.capacity_litres} L</td>
                  <td className={td}><Badge tone={statusTone[b.status]}>{label(b.status)}</Badge></td>
                  <td className={`${td} text-right`}>
                    <div className="inline-flex items-center gap-0.5">
                      <IconButton icon={Activity} label={`Fill history for ${b.code}`} onClick={() => setReadingsFor(b)} />
                      <IconButton icon={Pencil} label={`Edit ${b.code}`} onClick={() => setEditing(b)} />
                      <Button size="sm" variant="ghost" icon={b.status === 'active' ? PowerOff : Power}
                        onClick={() => action.mutate({ b, op: b.status === 'active' ? 'deactivate' : 'activate' })}>
                        {b.status === 'active' ? 'Deactivate' : 'Activate'}
                      </Button>
                      <IconButton icon={Trash2} label={`Delete ${b.code}`} className="hover:bg-red-50 hover:text-red-700"
                        onClick={() => confirm(`Delete dustbin ${b.code}? This also removes its readings. Bins with collection history can only be deactivated.`) && action.mutate({ b, op: 'delete' })} />
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          )}
      </Card>

      {editing && <DustbinForm bin={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={refresh} />}
      {readingsFor && <Readings bin={readingsFor} threshold={threshold} onClose={() => setReadingsFor(null)} />}
    </>
  )
}

function DustbinForm({ bin, onClose, onSaved }: { bin: Dustbin | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<Form>(bin ? {
    code: bin.code, location: bin.location, latitude: String(bin.latitude ?? ''), longitude: String(bin.longitude ?? ''),
    capacity_litres: String(bin.capacity_litres), waste_type: bin.waste_type, accumulation_rate: String(bin.accumulation_rate),
    area_type: bin.area_type ?? 'residential',
  } : emptyForm)
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = useMutation({
    mutationFn: async () => {
      const body = {
        location: f.location, latitude: num(f.latitude), longitude: num(f.longitude), capacity_litres: Number(f.capacity_litres),
        waste_type: f.waste_type, accumulation_rate: Number(f.accumulation_rate), area_type: f.area_type,
      }
      if (bin) await api.patch(`/dustbins/${bin.id}`, body)
      else await api.post('/dustbins', { ...body, code: f.code })
    },
    onSuccess: () => { onSaved(); onClose() },
  })
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate() }
  const lat = num(f.latitude), lng = num(f.longitude)

  return (
    <Modal open wide title={bin ? `Edit dustbin ${bin.code}` : 'Add dustbin'}
      description={bin ? undefined : 'New dustbins start empty. The simulator raises the level by the accumulation rate each simulated hour.'}
      onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" hint={bin ? 'The code cannot be changed.' : 'Unique, for example DB-0121.'}>
          <input className={`${inputCls} font-mono`} required minLength={2} disabled={!!bin} value={f.code} onChange={set('code')} />
        </Field>
        <Field label="Location">
          <input className={inputCls} required minLength={2} value={f.location} onChange={set('location')} />
        </Field>
        <Field label="Waste type">
          <select className={inputCls} value={f.waste_type} onChange={set('waste_type')}>
            <option>General waste</option><option>Recyclable</option><option>Organic</option><option>Hazardous</option>
          </select>
        </Field>
        <Field label="Area type">
          <select className={inputCls} value={f.area_type} onChange={set('area_type')}>
            {AREA_TYPES.map((a) => <option key={a} value={a}>{label(a)}</option>)}
          </select>
        </Field>
        <Field label="Capacity (litres)">
          <input className={`${inputCls} num`} type="number" min="1" required value={f.capacity_litres} onChange={set('capacity_litres')} />
        </Field>
        <Field label="Accumulation rate (% per hour)" hint="How fast the simulator fills this dustbin.">
          <input className={`${inputCls} num`} type="number" step="0.1" min="0" max="100" required value={f.accumulation_rate} onChange={set('accumulation_rate')} />
        </Field>
        <Field label="Latitude"><input className={`${inputCls} num`} type="number" step="any" min="-90" max="90" value={f.latitude} onChange={set('latitude')} /></Field>
        <Field label="Longitude"><input className={`${inputCls} num`} type="number" step="any" min="-180" max="180" value={f.longitude} onChange={set('longitude')} /></Field>
        <div className="sm:col-span-2">
          <p className="mb-1.5 text-xs text-slate-500">Or search a place, or click the map, to set the coordinates.</p>
          <div className="overflow-hidden rounded-md border border-line">
            <AppMap height={260} autoFit={false} searchable onPick={(la, ln) => setF((cur) => ({ ...cur, latitude: la.toFixed(6), longitude: ln.toFixed(6) }))}
              onSearchPick={(_la, _ln, name) => setF((cur) => (cur.location ? cur : { ...cur, location: name }))}
              center={lat != null && lng != null ? [lat, lng] : LAHORE}
              markers={lat != null && lng != null ? [{ id: 'picked', lat, lng, color: '#1d4ed8', size: 18 }] : []} />
          </div>
        </div>
        <div className="sm:col-span-2"><ErrorBox error={save.error} /></div>
        <FormActions>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{bin ? 'Save changes' : 'Add dustbin'}</Button>
        </FormActions>
      </form>
    </Modal>
  )
}

function Readings({ bin, threshold, onClose }: { bin: Dustbin; threshold: number; onClose: () => void }) {
  const q = useQuery({ queryKey: ['readings', bin.id], queryFn: async () => (await api.get<Reading[]>(`/dustbins/${bin.id}/readings?limit=50`)).data })
  const data = [...(q.data ?? [])].reverse().map((r) => ({ ...r, time: fmtDateTime(r.recorded_at) }))
  return (
    <Modal open wide title={`Fill history · ${bin.code}`} description="Last 50 readings. Values come from the simulator unless marked otherwise." onClose={onClose}>
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={q.error} onRetry={() => q.refetch()} /> : data.length < 2 ? (
        <EmptyState icon={Activity} title="Not enough readings yet" text="Run the simulator (Simulate 1 hour) or switch on the background simulator in Settings." />
      ) : (
        <>
          <div className="h-56">
            <ResponsiveContainer>
              <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke="var(--color-line)" vertical={false} />
                <XAxis dataKey="time" hide />
                <YAxis domain={[0, 100]} fontSize={11} tickLine={false} axisLine={false} unit="%" />
                <ReferenceLine y={threshold} stroke="#b91c1c" strokeDasharray="4 4" label={{ value: `Threshold ${threshold}%`, fontSize: 11, fill: '#b91c1c', position: 'insideTopRight' }} />
                <Tooltip formatter={(v) => [`${Number(v).toFixed(1)}%`, 'Fill']} />
                <Line type="monotone" dataKey="fill_percentage" stroke="#1d4ed8" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 max-h-60 overflow-y-auto rounded-md border border-line">
            <Table head={['Time', 'Fill', 'Source']}>
              {q.data!.map((r) => (
                <tr key={r.id}>
                  <td className={td}>{fmtDateTime(r.recorded_at)}</td>
                  <td className={`${td} num font-mono text-xs`}>{r.fill_percentage.toFixed(1)}%</td>
                  <td className={td}>{r.is_simulated ? <SimulatedTag /> : <Badge tone="gray" dot={false}>Manual override</Badge>}</td>
                </tr>
              ))}
            </Table>
          </div>
        </>
      )}
    </Modal>
  )
}

function ForecastCell({ item }: { item?: { predicted_hours_to_full: number; status: 'full' | 'soon' | 'later' } }) {
  if (!item) return <span className="text-slate-400">–</span>
  if (item.status === 'full') return <Badge tone="red">Full now</Badge>
  const h = item.predicted_hours_to_full
  return <span className={`num font-mono text-xs ${item.status === 'soon' ? 'text-amber-700' : 'text-slate-600'}`}>~{h < 10 ? h.toFixed(1) : Math.round(h)} h</span>
}
