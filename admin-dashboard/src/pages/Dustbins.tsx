import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { api } from '../api/client'
import { AREA_TYPES, type Dustbin, type FillForecast, type Reading, type SystemSettings } from '../api/types'
import { AppMap, DustbinMap, LAHORE } from '../components/MapView'
import { Badge, Button, Card, Empty, ErrorBox, Field, FillBar, inputCls, Loading, Modal, PageHeader, statusTone, Table, td } from '../components/ui'
import { fmtDateTime } from '../lib/format'

type Form = {
  code: string; location: string; latitude: string; longitude: string; capacity_litres: string
  waste_type: string; accumulation_rate: string; fill_percentage: string; area_type: string
}
const emptyForm: Form = { code: '', location: '', latitude: '', longitude: '', capacity_litres: '120', waste_type: 'General waste', accumulation_rate: '2', fill_percentage: '0', area_type: 'residential' }
const num = (v: string) => (v.trim() === '' ? null : Number(v))

export default function Dustbins() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [onlyFull, setOnlyFull] = useState(false)
  const [view, setView] = useState<'table' | 'map'>('table')
  const [editing, setEditing] = useState<Dustbin | 'new' | null>(null)
  const [fillFor, setFillFor] = useState<Dustbin | null>(null)
  const [readingsFor, setReadingsFor] = useState<Dustbin | null>(null)
  // ML forecast: hours until each active bin reaches 80% (refreshes with the dustbin list)
  const forecast = useQuery({ queryKey: ['dustbins', 'forecast'], queryFn: async () => (await api.get<FillForecast>('/fill-levels/forecast')).data })
  const forecastOf = (id: number) => forecast.data?.items.find((i) => i.dustbin_id === id)

  const params = new URLSearchParams()
  if (search) params.set('search', search)
  if (status) params.set('status', status)
  if (onlyFull) params.set('needs_collection', 'true')
  const bins = useQuery({ queryKey: ['dustbins', params.toString()], queryFn: async () => (await api.get<Dustbin[]>(`/dustbins?${params}`)).data })
  const settings = useQuery({ queryKey: ['settings'], queryFn: async () => (await api.get<SystemSettings>('/settings')).data })
  const threshold = settings.data?.fill_threshold ?? 80

  const refresh = () => qc.invalidateQueries()
  const action = useMutation({
    mutationFn: ({ b, op }: { b: Dustbin; op: 'activate' | 'deactivate' | 'delete' }) =>
      op === 'delete' ? api.delete(`/dustbins/${b.id}`) : api.post(`/dustbins/${b.id}/${op}`),
    onSuccess: refresh,
  })
  const simulate = useMutation({ mutationFn: () => api.post('/fill-levels/simulate', { hours: 1 }), onSuccess: refresh })

  return (
    <>
      <PageHeader
        title="Dustbins"
        subtitle={`Fill levels are simulated from each bin's accumulation rate. Collection threshold: ${threshold}%.`}
        actions={<>
          <Button variant="secondary" onClick={() => simulate.mutate()} disabled={simulate.isPending}>▶ Simulate 1 hour</Button>
          <Button onClick={() => setEditing('new')}>+ Add dustbin</Button>
        </>}
      />
      <ErrorBox error={action.error || simulate.error} />
      <Card
        title={<div className="flex gap-1">
          {(['table', 'map'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={`rounded-md px-3 py-1 text-sm ${view === v ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {v === 'table' ? 'Table' : 'Map'}
            </button>
          ))}
        </div>}
        actions={<>
          <input className={`${inputCls} w-48`} placeholder="Search code or location" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className={`${inputCls} w-32`} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All status</option><option value="active">Active</option><option value="inactive">Inactive</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={onlyFull} onChange={(e) => setOnlyFull(e.target.checked)} /> Needs collection
          </label>
        </>}
      >
        {bins.isLoading ? <Loading /> : bins.error ? <ErrorBox error={bins.error} /> : !bins.data?.length ? <Empty text="No dustbins found." /> : view === 'map' ? (
          <DustbinMap bins={bins.data} threshold={threshold} height={520} />
        ) : (
          <Table head={['Code', 'Location', 'Fill level', 'Predicted full (ML)', 'Rate', 'Capacity', 'Status', '', 'Actions']}>
            {bins.data.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50">
                <td className={`${td} font-medium`}>{b.code}</td>
                <td className={td}>{b.location}<div className="text-xs text-slate-400">{b.waste_type} · {b.area_type ?? 'residential'}</div></td>
                <td className={td}><FillBar value={b.fill_percentage} threshold={threshold} /></td>
                <td className={td}><ForecastCell item={forecastOf(b.id)} /></td>
                <td className={td}>{b.accumulation_rate}%/h</td>
                <td className={td}>{b.capacity_litres} L</td>
                <td className={td}><Badge tone={statusTone[b.status]}>{b.status}</Badge></td>
                <td className={td}>{b.needs_collection && <Badge tone="red">Needs collection</Badge>}</td>
                <td className={td}>
                  <div className="flex gap-1">
                    <Button size="sm" variant="secondary" onClick={() => setEditing(b)}>Edit</Button>
                    <Button size="sm" variant="secondary" onClick={() => setFillFor(b)}>Set fill</Button>
                    <Button size="sm" variant="secondary" onClick={() => setReadingsFor(b)}>Readings</Button>
                    <Button size="sm" variant="ghost" onClick={() => action.mutate({ b, op: b.status === 'active' ? 'deactivate' : 'activate' })}>
                      {b.status === 'active' ? 'Deactivate' : 'Activate'}
                    </Button>
                    <Button size="sm" variant="ghost" className="text-red-600" onClick={() => confirm(`Delete ${b.code}?`) && action.mutate({ b, op: 'delete' })}>Delete</Button>
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {editing && <DustbinForm bin={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={refresh} />}
      {fillFor && <SetFill bin={fillFor} onClose={() => setFillFor(null)} onSaved={refresh} />}
      {readingsFor && <Readings bin={readingsFor} onClose={() => setReadingsFor(null)} />}
    </>
  )
}

function DustbinForm({ bin, onClose, onSaved }: { bin: Dustbin | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<Form>(bin ? {
    code: bin.code, location: bin.location, latitude: String(bin.latitude ?? ''), longitude: String(bin.longitude ?? ''),
    capacity_litres: String(bin.capacity_litres), waste_type: bin.waste_type, accumulation_rate: String(bin.accumulation_rate),
    fill_percentage: String(bin.fill_percentage), area_type: bin.area_type ?? 'residential',
  } : emptyForm)
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = useMutation({
    mutationFn: async () => {
      const body = {
        location: f.location, latitude: num(f.latitude), longitude: num(f.longitude), capacity_litres: Number(f.capacity_litres),
        waste_type: f.waste_type, accumulation_rate: Number(f.accumulation_rate), area_type: f.area_type,
      }
      if (bin) await api.patch(`/dustbins/${bin.id}`, body)
      else await api.post('/dustbins', { ...body, code: f.code, fill_percentage: Number(f.fill_percentage) })
    },
    onSuccess: () => { onSaved(); onClose() },
  })
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate() }

  return (
    <Modal open title={bin ? `Edit ${bin.code}` : 'Add dustbin'} onClose={onClose}>
      <form onSubmit={submit} className="grid grid-cols-2 gap-3">
        <Field label="Code"><input className={inputCls} required disabled={!!bin} value={f.code} onChange={set('code')} placeholder="DB-0121" /></Field>
        <Field label="Waste type">
          <select className={inputCls} value={f.waste_type} onChange={set('waste_type')}>
            <option>General waste</option><option>Recyclable</option><option>Organic</option><option>Hazardous</option>
          </select>
        </Field>
        <Field label="Location"><input className={inputCls} required value={f.location} onChange={set('location')} /></Field>
        <Field label="Area type" hint="Used by the fill-level forecast">
          <select className={inputCls} value={f.area_type} onChange={set('area_type')}>
            {AREA_TYPES.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </Field>
        <Field label="Latitude"><input className={inputCls} type="number" step="any" value={f.latitude} onChange={set('latitude')} placeholder="31.5204" /></Field>
        <Field label="Longitude"><input className={inputCls} type="number" step="any" value={f.longitude} onChange={set('longitude')} placeholder="74.3587" /></Field>
        <div className="col-span-2">
          <p className="mb-1 text-xs text-slate-500">Or click on the map to set the location.</p>
          <AppMap height={220} autoFit={false} onPick={(lat, lng) => setF({ ...f, latitude: lat.toFixed(6), longitude: lng.toFixed(6) })}
            center={num(f.latitude) != null && num(f.longitude) != null ? [num(f.latitude)!, num(f.longitude)!] : LAHORE}
            markers={num(f.latitude) != null && num(f.longitude) != null ? [{ id: 'picked', lat: num(f.latitude)!, lng: num(f.longitude)!, color: '#0ea5e9', size: 18 }] : []} />
        </div>
        <Field label="Capacity (litres)"><input className={inputCls} type="number" min="1" required value={f.capacity_litres} onChange={set('capacity_litres')} /></Field>
        <Field label="Accumulation rate (%/hour)"><input className={inputCls} type="number" step="0.1" min="0" max="100" required value={f.accumulation_rate} onChange={set('accumulation_rate')} /></Field>
        {!bin && <Field label="Starting fill (%)"><input className={inputCls} type="number" min="0" max="100" value={f.fill_percentage} onChange={set('fill_percentage')} /></Field>}
        <div className="col-span-2"><ErrorBox error={save.error} /></div>
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>Save</Button>
        </div>
      </form>
    </Modal>
  )
}

function SetFill({ bin, onClose, onSaved }: { bin: Dustbin; onClose: () => void; onSaved: () => void }) {
  const [value, setValue] = useState(bin.fill_percentage.toFixed(0))
  const save = useMutation({
    mutationFn: () => api.put(`/dustbins/${bin.id}/fill-level`, { fill_percentage: Number(value) }),
    onSuccess: () => { onSaved(); onClose() },
  })
  return (
    <Modal open title={`Set fill level - ${bin.code}`} onClose={onClose}>
      <p className="mb-3 text-sm text-slate-500">Manual override, stored as a non-simulated reading. Reaching the threshold creates an alert and a collection task.</p>
      <div className="flex items-center gap-3">
        <input type="range" min="0" max="100" value={value} onChange={(e) => setValue(e.target.value)} className="flex-1" />
        <span className="w-12 text-right font-semibold">{value}%</span>
      </div>
      <ErrorBox error={save.error} />
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={() => save.mutate()} disabled={save.isPending}>Save</Button>
      </div>
    </Modal>
  )
}

function Readings({ bin, onClose }: { bin: Dustbin; onClose: () => void }) {
  const q = useQuery({ queryKey: ['readings', bin.id], queryFn: async () => (await api.get<Reading[]>(`/dustbins/${bin.id}/readings?limit=50`)).data })
  const data = [...(q.data ?? [])].reverse().map((r) => ({ ...r, time: fmtDateTime(r.recorded_at) }))
  return (
    <Modal open wide title={`Fill-level readings - ${bin.code}`} onClose={onClose}>
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={q.error} /> : (
        <>
          <div className="h-56">
            <ResponsiveContainer>
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="time" hide />
                <YAxis domain={[0, 100]} fontSize={11} />
                <Tooltip />
                <Line type="monotone" dataKey="fill_percentage" name="Fill %" stroke="#10b981" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 max-h-60 overflow-y-auto">
            <Table head={['Time', 'Fill', 'Distance', 'Weight', 'Temp', 'Humidity', 'Gas', 'Battery', 'Source']}>
              {q.data!.map((r) => (
                <tr key={r.id}>
                  <td className={td}>{fmtDateTime(r.recorded_at)}</td>
                  <td className={td}>{r.fill_percentage.toFixed(1)}%</td>
                  <td className={td}>{show(r.distance_cm, ' cm')}</td>
                  <td className={td}>{show(r.weight_kg, ' kg')}</td>
                  <td className={td}>{show(r.temperature_c, ' °C')}</td>
                  <td className={td}>{show(r.humidity_pct, '%')}</td>
                  <td className={td}>{show(r.gas_ppm, ' ppm')}</td>
                  <td className={td}>{show(r.battery_pct, '%')}</td>
                  <td className={td}><Badge tone={r.is_simulated ? 'blue' : 'purple'}>{r.is_simulated ? 'Simulated' : 'Manual / device'}</Badge></td>
                </tr>
              ))}
            </Table>
          </div>
        </>
      )}
    </Modal>
  )
}

const show = (v: number | null, unit: string) => (v == null ? '-' : `${v}${unit}`)

function ForecastCell({ item }: { item?: { predicted_hours_to_full: number; status: 'full' | 'soon' | 'later' } }) {
  if (!item) return <span className="text-slate-400">-</span>
  if (item.status === 'full') return <Badge tone="red">Full now</Badge>
  const h = item.predicted_hours_to_full
  return <Badge tone={item.status === 'soon' ? 'yellow' : 'gray'}>in ~{h < 10 ? h.toFixed(1) : Math.round(h)} h</Badge>
}
