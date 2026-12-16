import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IdCard, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { api } from '../api/client'
import type { Availability, Driver, User, Vehicle } from '../api/types'
import {
  Badge, Button, Card, Code, EmptyState, ErrorBox, Field, FormActions, IconButton, inputCls, Loading, Modal, PageHeader,
  SearchInput, statusTone, Table, td, Toolbar, tr,
} from '../components/ui'
import { label } from '../lib/format'

const num = (v: string) => (v.trim() === '' ? null : Number(v))
const AVAIL: Availability[] = ['available', 'busy', 'unavailable']

export default function Drivers() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [availability, setAvailability] = useState('')
  const [editing, setEditing] = useState<Driver | 'new' | null>(null)
  const [accountFor, setAccountFor] = useState<Driver | null>(null)

  const params = new URLSearchParams()
  if (search) params.set('search', search)
  if (availability) params.set('availability', availability)
  const filtered = !!(search || availability)
  const drivers = useQuery({ queryKey: ['drivers', params.toString()], queryFn: async () => (await api.get<Driver[]>(`/drivers?${params}`)).data })
  // login accounts, to show whether a linked account is active or suspended
  const accounts = useQuery({ queryKey: ['users', 'driver'], queryFn: async () => (await api.get<User[]>('/users?role=driver')).data })
  const accountOf = (d: Driver) => accounts.data?.find((u) => u.id === d.user_id)

  const refresh = () => qc.invalidateQueries()
  const setAvail = useMutation({
    mutationFn: ({ id, value }: { id: number; value: Availability }) => api.patch(`/drivers/${id}/availability`, { availability: value }),
    onSuccess: refresh,
  })
  const setStatus = useMutation({
    mutationFn: ({ userId, status }: { userId: number; status: 'active' | 'suspended' }) => api.patch(`/users/${userId}/status`, { status }),
    onSuccess: refresh,
  })
  const remove = useMutation({ mutationFn: (id: number) => api.delete(`/drivers/${id}`), onSuccess: refresh })
  const count = drivers.data?.length ?? 0

  return (
    <>
      <PageHeader title="Drivers" subtitle="Driver profiles, availability and driver-app logins. Codes (DRV-001, DRV-002, …) are assigned automatically."
        actions={<Button icon={Plus} onClick={() => setEditing('new')}>Add driver</Button>} />
      <ErrorBox error={setAvail.error || remove.error || setStatus.error} />

      <Card flush>
        {(count > 0 || filtered) && (
          <Toolbar>
            <SearchInput label="Search name, code or phone" className="w-full sm:w-64" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select aria-label="Filter by availability" className={`${inputCls} w-auto`} value={availability} onChange={(e) => setAvailability(e.target.value)}>
              <option value="">Any availability</option>
              {AVAIL.map((a) => <option key={a} value={a}>{label(a)}</option>)}
            </select>
            {drivers.data && <span className="num ml-auto text-[13px] text-slate-600">{count} driver{count === 1 ? '' : 's'}</span>}
          </Toolbar>
        )}
        {drivers.isLoading ? <Loading text="Loading drivers" />
          : drivers.error ? <div className="p-4"><ErrorBox error={drivers.error} onRetry={() => drivers.refetch()} /></div>
          : !count ? (
            filtered ? <EmptyState title="No drivers match these filters" text="Clear the search or filter to see every driver." />
              : <EmptyState icon={IdCard} title="No drivers yet. Add the first one"
                  text="Add a driver profile, then create their driver-app login from this list."
                  action={<Button icon={Plus} onClick={() => setEditing('new')}>Add driver</Button>} />
          ) : (
            <Table caption="Drivers" head={['Code', 'Driver', 'Phone', 'Vehicle', 'Availability', 'Driver-app login', <span key="a" className="sr-only">Actions</span>]}>
              {drivers.data!.map((d) => {
                const acc = accountOf(d)
                return (
                  <tr key={d.id} className={tr}>
                    <td className={td}><Code>{d.code}</Code></td>
                    <td className={td}>
                      <div className="font-medium text-slate-900">{d.name}</div>
                      <div className="text-xs text-slate-500">{d.license_no ? `Licence ${d.license_no}` : 'No licence number'}</div>
                    </td>
                    <td className={`${td} num`}>{d.phone ?? <span className="text-slate-400">–</span>}</td>
                    <td className={td}>{d.vehicle ? <><Code>{d.vehicle.plate_number}</Code> <span className="text-xs text-slate-500">· {d.vehicle.capacity_kg} kg</span></> : <span className="text-slate-400">None</span>}</td>
                    <td className={td}>
                      <select aria-label={`Availability of ${d.name}`} value={d.availability}
                        onChange={(e) => setAvail.mutate({ id: d.id, value: e.target.value as Availability })}
                        className={`h-8 cursor-pointer rounded-md border px-2 text-[13px] font-medium ${d.availability === 'available' ? 'border-brand-200 bg-brand-50 text-brand-800' : d.availability === 'busy' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-slate-300 bg-slate-50 text-slate-700'}`}>
                        {AVAIL.map((a) => <option key={a} value={a}>{label(a)}</option>)}
                      </select>
                    </td>
                    <td className={td}>
                      {!d.user_id ? (
                        <Button size="sm" variant="secondary" icon={KeyRound} onClick={() => setAccountFor(d)}>Create login</Button>
                      ) : acc ? (
                        <div className="flex items-center gap-2">
                          <Badge tone={statusTone[acc.status]}>{label(acc.status)}</Badge>
                          <span className="max-w-40 truncate text-xs text-slate-500">{acc.email}</span>
                          {acc.status !== 'suspended'
                            ? <Button size="sm" variant="ghost" onClick={() => confirm(`Suspend ${acc.email}? They will not be able to sign in.`) && setStatus.mutate({ userId: acc.id, status: 'suspended' })}>Suspend</Button>
                            : <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ userId: acc.id, status: 'active' })}>Activate</Button>}
                        </div>
                      ) : <Badge tone="green">Linked</Badge>}
                    </td>
                    <td className={`${td} text-right`}>
                      <IconButton icon={Pencil} label={`Edit ${d.name}`} onClick={() => setEditing(d)} />
                      <IconButton icon={Trash2} label={`Delete ${d.name}`} className="hover:bg-red-50 hover:text-red-700"
                        onClick={() => confirm(`Delete driver ${d.name}? A linked login is suspended, not deleted.`) && remove.mutate(d.id)} />
                    </td>
                  </tr>
                )
              })}
            </Table>
          )}
      </Card>
      {editing && <DriverForm driver={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={refresh} />}
      {accountFor && <CreateAccount driver={accountFor} onClose={() => setAccountFor(null)} onSaved={refresh} />}
    </>
  )
}

function DriverForm({ driver, onClose, onSaved }: { driver: Driver | null; onClose: () => void; onSaved: () => void }) {
  const vehicles = useQuery({ queryKey: ['vehicles', ''], queryFn: async () => (await api.get<Vehicle[]>('/vehicles')).data })
  const [f, setF] = useState({
    name: driver?.name ?? '', phone: driver?.phone ?? '', license_no: driver?.license_no ?? '',
    joining_date: driver?.joining_date ?? '', vehicle_id: driver?.vehicle_id ? String(driver.vehicle_id) : '',
    last_latitude: driver?.last_latitude != null ? String(driver.last_latitude) : '',
    last_longitude: driver?.last_longitude != null ? String(driver.last_longitude) : '',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: f.name, phone: f.phone || null, license_no: f.license_no || null, joining_date: f.joining_date || null,
        vehicle_id: f.vehicle_id ? Number(f.vehicle_id) : null, last_latitude: num(f.last_latitude), last_longitude: num(f.last_longitude),
      }
      return driver ? api.patch(`/drivers/${driver.id}`, body) : api.post('/drivers', body)
    },
    onSuccess: () => { onSaved(); onClose() },
  })
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate() }
  return (
    <Modal open title={driver ? `Edit ${driver.code} · ${driver.name}` : 'Add driver'}
      description={driver ? undefined : 'A driver code is assigned when you save.'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Full name"><input className={inputCls} required minLength={2} autoComplete="off" value={f.name} onChange={set('name')} /></Field></div>
        <Field label="Phone"><input className={inputCls} type="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Licence number"><input className={inputCls} value={f.license_no} onChange={set('license_no')} /></Field>
        <Field label="Joining date"><input className={inputCls} type="date" value={f.joining_date} onChange={set('joining_date')} /></Field>
        <Field label="Vehicle" hint={vehicles.data && !vehicles.data.length ? undefined : 'A vehicle can belong to one driver only.'}>
          <select className={inputCls} value={f.vehicle_id} onChange={set('vehicle_id')}>
            <option value="">No vehicle</option>
            {vehicles.data?.map((v) => <option key={v.id} value={v.id}>{v.plate_number} · {v.vehicle_type}</option>)}
          </select>
          {vehicles.data && !vehicles.data.length && <span className="mt-1 block text-xs text-slate-500">No vehicles yet. <Link className="font-medium text-brand-700 hover:underline" to="/vehicles">Add one in Vehicles</Link>.</span>}
        </Field>
        <Field label="Base latitude" hint="Optional. Start point for distance calculations.">
          <input className={`${inputCls} num`} type="number" step="any" min="-90" max="90" value={f.last_latitude} onChange={set('last_latitude')} />
        </Field>
        <Field label="Base longitude">
          <input className={`${inputCls} num`} type="number" step="any" min="-180" max="180" value={f.last_longitude} onChange={set('last_longitude')} />
        </Field>
        <div className="sm:col-span-2"><ErrorBox error={save.error} /></div>
        <FormActions>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{driver ? 'Save changes' : 'Add driver'}</Button>
        </FormActions>
      </form>
    </Modal>
  )
}

function CreateAccount({ driver, onClose, onSaved }: { driver: Driver; onClose: () => void; onSaved: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const save = useMutation({
    mutationFn: () => api.post('/users/drivers', { driver_id: driver.id, email, password }),
    onSuccess: () => { onSaved(); onClose() },
  })
  return (
    <Modal open title={`Driver-app login for ${driver.name}`} description="The driver signs in to the mobile app with these details." onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-4">
        <Field label="Email"><input className={inputCls} type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Temporary password" hint="At least 8 characters with upper case, lower case and a digit. Share it with the driver privately.">
          <input className={inputCls} type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <ErrorBox error={save.error} />
        <FormActions>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>Create login</Button>
        </FormActions>
      </form>
    </Modal>
  )
}
