import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { api } from '../api/client'
import type { Driver, Emergency, EmergencyDetail, EmergencySuggestions, EmergencyType } from '../api/types'
import { SuggestionList, SyntheticNote } from '../components/Suggestions'
import { Badge, Button, Card, Empty, ErrorBox, Field, inputCls, Loading, Modal, PageHeader, statusTone, Table, td } from '../components/ui'
import { fmtDateTime, label } from '../lib/format'

const TYPES: EmergencyType[] = ['vehicle_breakdown', 'heavy_traffic', 'road_blockage', 'other']

export default function Emergencies() {
  const qc = useQueryClient()
  const [status, setStatus] = useState('reported')
  const [selected, setSelected] = useState<number | null>(null)
  const [reporting, setReporting] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  // on phones the panel sits under the list: bring it into view when a report is picked
  useEffect(() => {
    if (selected && window.innerWidth < 1280) panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [selected])
  const list = useQuery({
    queryKey: ['emergencies', status],
    queryFn: async () => (await api.get<Emergency[]>(`/emergencies${status ? `?status=${status}` : ''}`)).data,
    refetchInterval: 15000,
  })

  return (
    <>
      <PageHeader title="Emergencies" subtitle="Driver reports. The ML model suggests replacement drivers; tasks move only after you confirm."
        actions={<Button variant="danger" onClick={() => setReporting(true)}>+ Report for a driver</Button>} />
      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-2" title="Reports" actions={
          <label className="flex items-center gap-2 text-sm text-slate-500">
            Show
            <select aria-label="Which reports to show" className={`${inputCls} w-36`} value={status}
              onChange={(e) => { setStatus(e.target.value); setSelected(null) }}>
              <option value="reported">Open reports</option><option value="resolved">Resolved reports</option><option value="">All reports</option>
            </select>
          </label>}>
          {list.isLoading ? <Loading /> : list.error ? <ErrorBox error={list.error} /> : !list.data?.length ? <Empty text="No emergencies." /> : (
            <ul className="divide-y divide-slate-100">
              {list.data.map((e) => (
                <li key={e.id}>
                  <button onClick={() => setSelected(e.id)} className={`w-full rounded-lg px-2 py-3 text-left ${selected === e.id ? 'bg-red-50' : 'hover:bg-slate-50'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800">{label(e.type)}</span>
                      <Badge tone={statusTone[e.status]}>{e.status}</Badge>
                    </div>
                    <div className="text-sm text-slate-600">{e.driver?.name} ({e.driver?.code})</div>
                    <div className="text-xs text-slate-400">{fmtDateTime(e.created_at)}{e.description ? ` · ${e.description}` : ''}</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="scroll-mt-4 xl:col-span-3" ref={panelRef}>
          {selected ? <EmergencyPanel id={selected} onChanged={() => qc.invalidateQueries()} /> : (
            <Card><Empty text="Pick a report to resolve it and to see affected tasks and replacement suggestions." /></Card>
          )}
        </div>
      </div>
      {reporting && <ReportModal onClose={() => setReporting(false)} onDone={() => qc.invalidateQueries()} />}
    </>
  )
}

function EmergencyPanel({ id, onChanged }: { id: number; onChanged: () => void }) {
  const detail = useQuery({ queryKey: ['emergency', id], queryFn: async () => (await api.get<EmergencyDetail>(`/emergencies/${id}`)).data })
  const drivers = useQuery({ queryKey: ['drivers', ''], queryFn: async () => (await api.get<Driver[]>('/drivers')).data })
  const driverName = (driverId: number | null) => drivers.data?.find((d) => d.id === driverId)?.name ?? (driverId ? `#${driverId}` : '-')
  const open = detail.data?.status === 'reported' && (detail.data?.affected_tasks.length ?? 0) > 0
  const sug = useQuery({
    queryKey: ['emergency-suggestions', id],
    queryFn: async () => (await api.get<EmergencySuggestions>(`/emergencies/${id}/suggestions`)).data,
    enabled: open,
  })
  const done = () => { onChanged() }
  const reassignAll = useMutation({ mutationFn: (driverId: number) => api.post(`/emergencies/${id}/reassign`, { to_driver_id: driverId }), onSuccess: done })
  const reassignOne = useMutation({
    mutationFn: ({ taskId, driverId }: { taskId: number; driverId: number }) => api.post(`/emergencies/${id}/reassign`, { to_driver_id: driverId, task_ids: [taskId] }),
    onSuccess: done,
  })
  const resolve = useMutation({ mutationFn: () => api.post(`/emergencies/${id}/resolve`), onSuccess: done })

  if (detail.isLoading) return <Card><Loading /></Card>
  if (detail.error) return <ErrorBox error={detail.error} />
  const e = detail.data!
  // best overall driver = first suggestion of the first task
  const best = sug.data?.tasks[0]?.suggestions[0]

  return (
    <div className="space-y-6">
      <Card title={`${label(e.type)} - ${e.driver?.name}`} actions={e.status === 'reported' && (
        <Button onClick={() => resolve.mutate()} disabled={resolve.isPending}>Mark resolved</Button>
      )}>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-slate-500">Status</dt><dd><Badge tone={statusTone[e.status]}>{e.status}</Badge></dd></div>
          <div><dt className="text-slate-500">Driver availability</dt><dd><Badge tone={statusTone[e.driver?.availability ?? 'busy']}>{e.driver?.availability}</Badge></dd></div>
          <div><dt className="text-slate-500">Reported</dt><dd>{fmtDateTime(e.created_at)}</dd></div>
          <div><dt className="text-slate-500">Location</dt><dd>{e.latitude != null ? `${e.latitude.toFixed(4)}, ${e.longitude?.toFixed(4)}` : '-'}</dd></div>
          <div className="col-span-2"><dt className="text-slate-500">Description</dt><dd>{e.description || '-'}</dd></div>
        </dl>
        <div className="mt-3"><ErrorBox error={resolve.error || reassignAll.error || reassignOne.error} /></div>
      </Card>

      {e.status === 'reported' && (
        <Card title={`Affected tasks (${e.affected_tasks.length})`}
          actions={best && <Button onClick={() => reassignAll.mutate(best.driver_id)} disabled={reassignAll.isPending}>Move all to {best.name}</Button>}>
          {e.affected_tasks.length === 0 ? <Empty text="This driver has no open tasks to reassign." /> : sug.isLoading ? <Loading text="Scoring replacement drivers..." /> : sug.error ? <ErrorBox error={sug.error} /> : (
            <div className="space-y-5">
              {sug.data?.tasks.map(({ task, suggestions }) => (
                <div key={task.id}>
                  <div className="text-sm font-semibold text-slate-700">Task #{task.id} · {task.dustbin?.code} · {task.dustbin?.location}</div>
                  <SuggestionList items={suggestions.slice(0, 3)} pickLabel="Move here" busy={reassignOne.isPending}
                    onPick={(driverId) => reassignOne.mutate({ taskId: task.id, driverId })} />
                </div>
              ))}
              {sug.data && <SyntheticNote text={sug.data.note} />}
            </div>
          )}
        </Card>
      )}

      <Card title="Reassignment history">
        {e.reassignments.length === 0 ? <Empty text="No tasks moved yet." /> : (
          <Table head={['Task', 'From driver', 'To driver', 'Reason', 'When']}>
            {e.reassignments.map((r) => (
              <tr key={r.id}>
                <td className={td}>#{r.task_id}</td>
                <td className={td}>{driverName(r.from_driver_id)}</td>
                <td className={td}>{driverName(r.to_driver_id)}</td>
                <td className={td}>{r.reason}</td>
                <td className={td}>{fmtDateTime(r.created_at)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  )
}

function ReportModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const drivers = useQuery({ queryKey: ['drivers', ''], queryFn: async () => (await api.get<Driver[]>('/drivers')).data })
  const [driverId, setDriverId] = useState('')
  const [type, setType] = useState<EmergencyType>('vehicle_breakdown')
  const [description, setDescription] = useState('')
  const save = useMutation({
    mutationFn: () => api.post('/emergencies', { driver_id: Number(driverId), type, description: description || null }),
    onSuccess: () => { onDone(); onClose() },
  })
  return (
    <Modal open title="Report emergency on behalf of a driver" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-3">
        <Field label="Driver">
          <select className={inputCls} required value={driverId} onChange={(e) => setDriverId(e.target.value)}>
            <option value="">Select driver</option>
            {drivers.data?.map((d) => <option key={d.id} value={d.id}>{d.code} - {d.name}</option>)}
          </select>
        </Field>
        <Field label="Type">
          <select className={inputCls} value={type} onChange={(e) => setType(e.target.value as EmergencyType)}>
            {TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}
          </select>
        </Field>
        <Field label="Description"><textarea className={inputCls} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <p className="text-xs text-slate-500">A vehicle breakdown makes the driver unavailable. Other types mark the driver as busy.</p>
        <ErrorBox error={save.error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger" disabled={save.isPending}>Report</Button>
        </div>
      </form>
    </Modal>
  )
}
