import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, ShieldCheck, UserPlus, Users as UsersIcon } from 'lucide-react'
import { useState } from 'react'

import { api } from '../api/client'
import type { Driver, User } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import {
  Badge, Button, Card, EmptyState, ErrorBox, Field, FormActions, inputCls, Loading, Modal, PageHeader, SearchInput, statusTone,
  Table, td, Toolbar, tr,
} from '../components/ui'
import { fmtDateTime, label } from '../lib/format'

const PW_HINT = 'At least 8 characters with upper case, lower case and a digit.'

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
      <PageHeader title="Accounts" subtitle="Login accounts. Admins use this dashboard; drivers use the mobile app. You cannot suspend your own account."
        actions={<>
          <Button variant="secondary" icon={UserPlus} onClick={() => setModal('driver')}>Driver account</Button>
          <Button icon={ShieldCheck} onClick={() => setModal('admin')}>Admin account</Button>
        </>} />
      <ErrorBox error={setStatus.error} />
      {pending.length > 0 && (
        <Card className="mb-5 border-amber-300" title={`Waiting for approval (${pending.length})`}>
          <p className="mb-3 text-sm text-slate-600">These drivers registered themselves in the driver app. They cannot log in or get tasks until you approve them.</p>
          <ul className="divide-y divide-slate-100">
            {pending.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-slate-800">{u.name}</div>
                  <div className="text-xs text-slate-500">{u.email}{u.phone ? ` · ${u.phone}` : ''} · registered {fmtDateTime(u.created_at)}</div>
                </div>
                <Button size="sm" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ u, status: 'active' })}>Approve</Button>
                <Button size="sm" variant="ghost" className="text-red-700" disabled={setStatus.isPending}
                  onClick={() => confirm(`Reject ${u.name}? The account will be suspended.`) && setStatus.mutate({ u, status: 'suspended' })}>Reject</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card flush>
        <Toolbar>
          <SearchInput label="Search name or email" className="w-full sm:w-64" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select aria-label="Filter by role" className={`${inputCls} w-auto`} value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">All roles</option><option value="admin">Admins</option><option value="driver">Drivers</option>
          </select>
          {users.data && <span className="num ml-auto text-[13px] text-slate-600">{users.data.length} account{users.data.length === 1 ? '' : 's'}</span>}
        </Toolbar>
        {users.isLoading ? <Loading text="Loading accounts" /> : users.error ? <div className="p-4"><ErrorBox error={users.error} onRetry={() => users.refetch()} /></div>
          : !users.data?.length ? <EmptyState icon={UsersIcon} title="No accounts match these filters" /> : (
          <Table caption="Accounts" head={['Name', 'Email', 'Role', 'Status', 'Created', <span key="a" className="sr-only">Actions</span>]}>
            {users.data.map((u) => (
              <tr key={u.id} className={tr}>
                <td className={`${td} font-medium text-slate-900`}>{u.name}{u.id === me?.id && <span className="ml-1.5 text-xs font-normal text-slate-500">(you)</span>}</td>
                <td className={td}>{u.email}</td>
                <td className={td}><Badge tone={u.role === 'admin' ? 'gray' : 'blue'} dot={false}>{label(u.role)}</Badge></td>
                <td className={td}><Badge tone={statusTone[u.status]}>{label(u.status)}</Badge></td>
                <td className={`${td} text-slate-600`}>{fmtDateTime(u.created_at)}</td>
                <td className={`${td} text-right`}>
                  <div className="inline-flex gap-1">
                    {u.id !== me?.id && (
                      <Button size="sm" variant="ghost" className={u.status === 'active' ? 'text-red-700 hover:bg-red-50' : 'text-brand-700'}
                        onClick={() => (u.status !== 'active' || confirm(`Suspend ${u.email}? They will not be able to sign in.`)) && setStatus.mutate({ u, status: u.status === 'active' ? 'suspended' : 'active' })}>
                        {u.status === 'active' ? 'Suspend' : u.status === 'pending' ? 'Approve' : 'Activate'}
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" icon={KeyRound} onClick={() => setResetFor(u)}>Reset password</Button>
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
    <Modal open title="New admin account" description="Admins can sign in to this dashboard only." onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-4">
        <Field label="Name"><input className={inputCls} required minLength={2} value={f.name} onChange={set('name')} /></Field>
        <Field label="Email"><input className={inputCls} type="email" required value={f.email} onChange={set('email')} /></Field>
        <Field label="Phone"><input className={inputCls} type="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Password" hint={PW_HINT}><input className={inputCls} type="password" required autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
        <ErrorBox error={save.error} />
        <FormActions>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>Create account</Button>
        </FormActions>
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
    <Modal open title="New driver account" description="Links a driver-app login to an existing driver profile." onClose={onClose}>
      {drivers.isLoading ? <Loading /> : drivers.error ? <ErrorBox error={drivers.error} /> : free.length === 0 ? (
        <EmptyState title={drivers.data?.length ? 'Every driver already has a login' : 'No driver profiles yet'}
          text="A driver account is linked to a driver profile. Add the driver in Drivers first." />
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-4">
          <Field label="Driver profile">
            <select className={inputCls} required value={driverId} onChange={(e) => setDriverId(e.target.value)}>
              <option value="">Select a driver</option>
              {free.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}
            </select>
          </Field>
          <Field label="Email"><input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password" hint={PW_HINT}><input className={inputCls} type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <ErrorBox error={save.error} />
          <FormActions>
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={save.isPending}>Create account</Button>
          </FormActions>
        </form>
      )}
    </Modal>
  )
}

function ResetPassword({ user, onClose }: { user: User; onClose: () => void }) {
  const [password, setPassword] = useState('')
  const save = useMutation({ mutationFn: () => api.post(`/users/${user.id}/reset-password`, { new_password: password }) })
  return (
    <Modal open title="Reset password" description={user.email} onClose={onClose}>
      {save.isSuccess ? (
        <div className="space-y-3">
          <div role="status" className="rounded-md border border-brand-200 bg-brand-50 px-3 py-2.5 text-sm text-brand-800">Password updated. Share it with the user privately.</div>
          <div className="flex justify-end"><Button onClick={onClose}>Done</Button></div>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-4">
          <Field label="New password" hint={PW_HINT}><input className={inputCls} type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <ErrorBox error={save.error} />
          <FormActions>
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={save.isPending}>Set password</Button>
          </FormActions>
        </form>
      )}
    </Modal>
  )
}
