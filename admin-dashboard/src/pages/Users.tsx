import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { api } from '../api/client'
import type { Driver, User } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Badge, Button, Card, Empty, ErrorBox, Field, inputCls, Loading, Modal, PageHeader, statusTone, Table, td } from '../components/ui'
import { fmtDateTime } from '../lib/format'

export default function Users() {
  const qc = useQueryClient()
  const { user: me } = useAuth()
  const [role, setRole] = useState('')
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState<'admin' | 'driver' | null>(null)
  const [resetFor, setResetFor] = useState<User | null>(null)

  const params = new URLSearchParams()
  if (role) params.set('role', role)
  if (search) params.set('search', search)
  const users = useQuery({ queryKey: ['users', params.toString()], queryFn: async () => (await api.get<User[]>(`/users?${params}`)).data })
  const setStatus = useMutation({
    mutationFn: ({ u, status }: { u: User; status: 'active' | 'suspended' }) => api.patch(`/users/${u.id}/status`, { status }),
    onSuccess: () => qc.invalidateQueries(), // drivers list (availability) changes too
  })
  const pending = users.data?.filter((u) => u.status === 'pending') ?? []

  return (
    <>
      <PageHeader title="Accounts" subtitle="Login accounts for admins (dashboard) and drivers (mobile app)."
        actions={<>
          <Button variant="secondary" onClick={() => setModal('driver')}>+ Driver account</Button>
          <Button onClick={() => setModal('admin')}>+ Admin account</Button>
        </>} />
      <ErrorBox error={setStatus.error} />
      {pending.length > 0 && (
        <Card className="mb-6 border-amber-300" title={`Waiting for approval (${pending.length})`}>
          <p className="mb-3 text-sm text-slate-600">These drivers registered themselves in the driver app. They cannot log in or get tasks until you approve them.</p>
          <ul className="divide-y divide-slate-100">
            {pending.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-slate-800">{u.name}</div>
                  <div className="text-xs text-slate-500">{u.email}{u.phone ? ` · ${u.phone}` : ''} · registered {fmtDateTime(u.created_at)}</div>
                </div>
                <Button size="sm" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ u, status: 'active' })}>Approve</Button>
                <Button size="sm" variant="ghost" className="text-red-600" disabled={setStatus.isPending}
                  onClick={() => confirm(`Reject ${u.name}? The account will be suspended.`) && setStatus.mutate({ u, status: 'suspended' })}>Reject</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card title="All accounts" actions={<>
        <input className={`${inputCls} w-56`} placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={`${inputCls} w-32`} value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option><option value="admin">Admins</option><option value="driver">Drivers</option>
        </select>
      </>}>
        {users.isLoading ? <Loading /> : users.error ? <ErrorBox error={users.error} /> : !users.data?.length ? <Empty text="No accounts found." /> : (
          <Table head={['Name', 'Email', 'Role', 'Status', 'Created', 'Actions']}>
            {users.data.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className={`${td} font-medium`}>{u.name}{u.id === me?.id && <span className="ml-1 text-xs text-slate-400">(you)</span>}</td>
                <td className={td}>{u.email}</td>
                <td className={td}><Badge tone={u.role === 'admin' ? 'purple' : 'blue'}>{u.role}</Badge></td>
                <td className={td}><Badge tone={statusTone[u.status]}>{u.status}</Badge></td>
                <td className={td}>{fmtDateTime(u.created_at)}</td>
                <td className={td}>
                  <div className="flex gap-1">
                    <Button size="sm" variant={u.status === 'active' ? 'ghost' : 'secondary'} className={u.status === 'active' ? 'text-red-600' : ''}
                      disabled={u.id === me?.id} onClick={() => setStatus.mutate({ u, status: u.status === 'active' ? 'suspended' : 'active' })}>
                      {u.status === 'active' ? 'Suspend' : u.status === 'pending' ? 'Approve' : 'Activate'}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setResetFor(u)}>Reset password</Button>
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {modal === 'admin' && <CreateAdmin onClose={() => setModal(null)} />}
      {modal === 'driver' && <CreateDriverAccount onClose={() => setModal(null)} />}
      {resetFor && <ResetPassword user={resetFor} onClose={() => setResetFor(null)} />}
    </>
  )
}

function CreateAdmin({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = useMutation({
    mutationFn: () => api.post('/users/admins', { ...f, phone: f.phone || null }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); onClose() },
  })
  return (
    <Modal open title="New admin account" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-3">
        <Field label="Name"><input className={inputCls} required minLength={2} value={f.name} onChange={set('name')} /></Field>
        <Field label="Email"><input className={inputCls} type="email" required value={f.email} onChange={set('email')} /></Field>
        <Field label="Phone"><input className={inputCls} value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Password" hint="Min 8 chars, upper + lower case and a digit."><input className={inputCls} type="password" required value={f.password} onChange={set('password')} /></Field>
        <ErrorBox error={save.error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>Create</Button>
        </div>
      </form>
    </Modal>
  )
}

function CreateDriverAccount({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const drivers = useQuery({ queryKey: ['drivers', ''], queryFn: async () => (await api.get<Driver[]>('/drivers')).data })
  const free = drivers.data?.filter((d) => !d.user_id) ?? []
  const [driverId, setDriverId] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const save = useMutation({
    mutationFn: () => api.post('/users/drivers', { driver_id: Number(driverId), email, password }),
    onSuccess: () => { qc.invalidateQueries(); onClose() },
  })
  return (
    <Modal open title="New driver account" onClose={onClose}>
      {drivers.isLoading ? <Loading /> : free.length === 0 ? <Empty text="Every driver profile already has an account. Add a driver first." /> : (
        <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-3">
          <Field label="Driver profile">
            <select className={inputCls} required value={driverId} onChange={(e) => setDriverId(e.target.value)}>
              <option value="">Select a driver</option>
              {free.map((d) => <option key={d.id} value={d.id}>{d.code} - {d.name}</option>)}
            </select>
          </Field>
          <Field label="Email"><input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password" hint="Min 8 chars, upper + lower case and a digit."><input className={inputCls} type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <ErrorBox error={save.error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>Create</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}

function ResetPassword({ user, onClose }: { user: User; onClose: () => void }) {
  const [password, setPassword] = useState('')
  const save = useMutation({ mutationFn: () => api.post(`/users/${user.id}/reset-password`, { new_password: password }) })
  return (
    <Modal open title={`Reset password - ${user.email}`} onClose={onClose}>
      {save.isSuccess ? (
        <div className="space-y-3">
          <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Password updated. Share it with the user securely.</div>
          <div className="flex justify-end"><Button onClick={onClose}>Done</Button></div>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-3">
          <Field label="New password" hint="Min 8 chars, upper + lower case and a digit."><input className={inputCls} type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <ErrorBox error={save.error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>Reset</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
