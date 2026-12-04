import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { api } from '../api/client'
import type { Driver, Dustbin, SuggestionsOut, Task } from '../api/types'
import { SuggestionList, SyntheticNote } from '../components/Suggestions'
import { Badge, Button, Card, Empty, ErrorBox, Field, inputCls, Loading, Modal, PageHeader, statusTone, Table, td } from '../components/ui'
import { fmtDateTime, label } from '../lib/format'

export default function Tasks() {
  const qc = useQueryClient()
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [openOnly, setOpenOnly] = useState(true)
  const [assignFor, setAssignFor] = useState<Task | null>(null)
  const [creating, setCreating] = useState(false)

  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (priority) params.set('priority', priority)
  if (openOnly && !status) params.set('open_only', 'true')
  const tasks = useQuery({ queryKey: ['tasks', params.toString()], queryFn: async () => (await api.get<Task[]>(`/tasks?${params}`)).data, refetchInterval: 15000 })

  const refresh = () => qc.invalidateQueries()
  const act = useMutation({
    mutationFn: ({ t, op }: { t: Task; op: 'cancel' | 'complete' }) => api.post(`/tasks/${t.id}/${op}`),
    onSuccess: refresh,
  })
  const check = useMutation({ mutationFn: () => api.post('/tasks/check-thresholds'), onSuccess: refresh })

  return (
    <>
      <PageHeader title="Collection tasks" subtitle="Tasks are created automatically when a dustbin reaches the threshold. Assign drivers using the ML suggestions."
        actions={<>
          <Button variant="secondary" onClick={() => check.mutate()} disabled={check.isPending}>Check thresholds now</Button>
          <Button onClick={() => setCreating(true)}>+ Manual task</Button>
        </>} />
      <ErrorBox error={act.error || check.error} />
      {check.data && <div className="mb-3 text-sm text-slate-500">Threshold check created {(check.data.data as Task[]).length} new task(s).</div>}
      <Card title="Tasks" actions={<>
        <select className={`${inputCls} w-36`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          {['pending', 'assigned', 'in_progress', 'completed', 'cancelled'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
        <select className={`${inputCls} w-32`} value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">Any priority</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={openOnly} disabled={!!status} onChange={(e) => setOpenOnly(e.target.checked)} /> Open only
        </label>
      </>}>
        {tasks.isLoading ? <Loading /> : tasks.error ? <ErrorBox error={tasks.error} /> : !tasks.data?.length ? <Empty text="No tasks match the filters." /> : (
          <Table head={['#', 'Dustbin', 'Fill at alert', 'Priority', 'Status', 'Driver', 'Created', 'Actions']}>
            {tasks.data.map((t) => {
              const open = ['pending', 'assigned', 'in_progress'].includes(t.status)
              return (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className={`${td} text-slate-400`}>{t.id}</td>
                  <td className={td}><span className="font-medium">{t.dustbin?.code}</span><div className="text-xs text-slate-400">{t.dustbin?.location}</div></td>
                  <td className={td}>{t.fill_at_creation.toFixed(0)}%</td>
                  <td className={td}><Badge tone={statusTone[t.priority]}>{t.priority}</Badge></td>
                  <td className={td}><Badge tone={statusTone[t.status]}>{label(t.status)}</Badge></td>
                  <td className={td}>{t.driver ? `${t.driver.name} (${t.driver.code})` : <span className="text-slate-400">-</span>}</td>
                  <td className={td}>{fmtDateTime(t.created_at)}</td>
                  <td className={td}>
                    {open && (
                      <div className="flex gap-1">
                        {(t.status === 'pending' || t.status === 'assigned') && (
                          <Button size="sm" onClick={() => setAssignFor(t)}>{t.status === 'pending' ? 'Assign' : 'Reassign'}</Button>
                        )}
                        {t.status !== 'pending' && <Button size="sm" variant="secondary" onClick={() => act.mutate({ t, op: 'complete' })}>Complete</Button>}
                        <Button size="sm" variant="ghost" className="text-red-600" onClick={() => confirm(`Cancel task #${t.id}?`) && act.mutate({ t, op: 'cancel' })}>Cancel</Button>
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </Table>
        )}
      </Card>
      {assignFor && <AssignModal task={assignFor} onClose={() => setAssignFor(null)} onDone={refresh} />}
      {creating && <CreateTask onClose={() => setCreating(false)} onDone={refresh} />}
    </>
  )
}

function AssignModal({ task, onClose, onDone }: { task: Task; onClose: () => void; onDone: () => void }) {
  const sug = useQuery({
    queryKey: ['suggestions', task.id],
    queryFn: async () => (await api.get<SuggestionsOut>(`/allocation/tasks/${task.id}/suggestions?top_k=6`)).data,
  })
  const drivers = useQuery({ queryKey: ['drivers', ''], queryFn: async () => (await api.get<Driver[]>('/drivers')).data })
  const [manual, setManual] = useState('')
  const assign = useMutation({
    mutationFn: (driverId: number) => api.post(`/tasks/${task.id}/assign`, { driver_id: driverId }),
    onSuccess: () => { onDone(); onClose() },
  })
  return (
    <Modal open wide title={`Assign task #${task.id} - ${task.dustbin?.code} (${task.dustbin?.location})`} onClose={onClose}>
      <h4 className="mb-1 text-sm font-semibold text-slate-700">ML suggestions (Random Forest)</h4>
      <p className="mb-2 text-xs text-slate-500">Ranked by predicted suitability. Nothing is assigned until you confirm.</p>
      {sug.isLoading ? <Loading text="Scoring drivers..." /> : sug.error ? <ErrorBox error={sug.error} /> : (
        <>
          <SuggestionList items={sug.data!.suggestions} onPick={(id) => assign.mutate(id)} busy={assign.isPending} />
          <SyntheticNote text={sug.data!.note} />
        </>
      )}
      <div className="mt-4 flex items-end gap-2 border-t border-slate-100 pt-4">
        <div className="flex-1">
          <Field label="Or choose any driver manually">
            <select className={inputCls} value={manual} onChange={(e) => setManual(e.target.value)}>
              <option value="">Select driver</option>
              {drivers.data?.filter((d) => d.availability !== 'unavailable').map((d) => (
                <option key={d.id} value={d.id}>{d.code} - {d.name} ({d.availability}, {d.current_workload} open)</option>
              ))}
            </select>
          </Field>
        </div>
        <Button disabled={!manual || assign.isPending} onClick={() => assign.mutate(Number(manual))}>Assign</Button>
      </div>
      <div className="mt-3"><ErrorBox error={assign.error} /></div>
    </Modal>
  )
}

function CreateTask({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const bins = useQuery({ queryKey: ['dustbins', 'status=active'], queryFn: async () => (await api.get<Dustbin[]>('/dustbins?status=active')).data })
  const [dustbinId, setDustbinId] = useState('')
  const [priority, setPriority] = useState('medium')
  const [notes, setNotes] = useState('')
  const save = useMutation({
    mutationFn: () => api.post('/tasks', { dustbin_id: Number(dustbinId), priority, notes: notes || null }),
    onSuccess: () => { onDone(); onClose() },
  })
  return (
    <Modal open title="Manual collection task" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-3">
        <Field label="Dustbin">
          <select className={inputCls} required value={dustbinId} onChange={(e) => setDustbinId(e.target.value)}>
            <option value="">Select dustbin</option>
            {bins.data?.map((b) => <option key={b.id} value={b.id}>{b.code} - {b.location} ({b.fill_percentage.toFixed(0)}%)</option>)}
          </select>
        </Field>
        <Field label="Priority">
          <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
          </select>
        </Field>
        <Field label="Notes"><textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <ErrorBox error={save.error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>Create</Button>
        </div>
      </form>
    </Modal>
  )
}
