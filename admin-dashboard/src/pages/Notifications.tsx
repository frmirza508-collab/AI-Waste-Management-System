import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { api } from '../api/client'
import type { Alert } from '../api/types'
import { Badge, Button, Card, Empty, ErrorBox, inputCls, Loading, PageHeader, statusTone } from '../components/ui'
import { fmtDateTime } from '../lib/format'

const LINK: Record<string, string> = { threshold: '/tasks', emergency: '/emergencies', reassignment: '/emergencies', system: '/', registration: '/users' }

export default function Notifications() {
  const qc = useQueryClient()
  const [type, setType] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const params = new URLSearchParams({ limit: '200' })
  if (type) params.set('type', type)
  if (unreadOnly) params.set('unread_only', 'true')
  const alerts = useQuery({ queryKey: ['notifications', params.toString()], queryFn: async () => (await api.get<Alert[]>(`/notifications?${params}`)).data, refetchInterval: 15000 })
  const refresh = () => { qc.invalidateQueries({ queryKey: ['notifications'] }); qc.invalidateQueries({ queryKey: ['unread-count'] }) }
  const read = useMutation({ mutationFn: (id: number) => api.post(`/notifications/${id}/read`), onSuccess: refresh })
  const readAll = useMutation({ mutationFn: () => api.post('/notifications/read-all'), onSuccess: refresh })

  return (
    <>
      <PageHeader title="Notifications" subtitle="Threshold alerts, emergency reports, reassignments and new driver registrations."
        actions={<Button variant="secondary" onClick={() => readAll.mutate()} disabled={readAll.isPending}>Mark all as read</Button>} />
      <ErrorBox error={read.error || readAll.error} />
      <Card actions={<>
        <select className={`${inputCls} w-40`} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option><option value="threshold">Threshold</option><option value="emergency">Emergency</option><option value="reassignment">Reassignment</option><option value="registration">Registration</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} /> Unread only</label>
      </>} title="Inbox">
        {alerts.isLoading ? <Loading /> : alerts.error ? <ErrorBox error={alerts.error} /> : !alerts.data?.length ? <Empty text="Nothing here." /> : (
          <ul className="divide-y divide-slate-100">
            {alerts.data.map((a) => (
              <li key={a.id} className={`flex flex-wrap items-start gap-3 px-2 py-3 ${a.is_read ? '' : 'bg-emerald-50/50'}`}>
                <div className="flex w-28 flex-col gap-1">
                  <Badge tone={statusTone[a.severity]}>{a.severity}</Badge>
                  <span className="text-xs text-slate-400">{a.type}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className={a.is_read ? 'text-slate-600' : 'font-semibold text-slate-900'}>{a.title}</div>
                  <div className="text-sm text-slate-500">{a.message}</div>
                  <div className="mt-1 text-xs text-slate-400">{fmtDateTime(a.created_at)}</div>
                </div>
                <div className="flex gap-1">
                  <Link to={LINK[a.type]} className="rounded-lg px-2.5 py-1 text-xs text-emerald-700 hover:bg-emerald-50">Open</Link>
                  {!a.is_read && <Button size="sm" variant="secondary" onClick={() => read.mutate(a.id)}>Mark read</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
