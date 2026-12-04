import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { api } from '../api/client'
import type { Availability, Driver, Vehicle } from '../api/types'
import { Badge, Button, Card, Empty, ErrorBox, Field, inputCls, Loading, Modal, PageHeader, Table, td } from '../components/ui'

const num = (v: string) => (v.trim() === '' ? null : Number(v))

export default function Drivers() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [availability, setAvailability] = useState('')
  const [editing, setEditing] = useState<Driver | 'new' | null>(null)
  const [accountFor, setAccountFor] = useState<Driver | null>(null)

  const params = new URLSearchParams()
  if (search) params.set('search', search)
  if (availability) params.set('availability', availability)
  const drivers = useQuery({ queryKey: ['drivers', params.toString()], queryFn: async () => (await api.get<Driver[]>(`/drivers?${params}`)).data })

  const refresh = () => qc.invalidateQueries()
  const setAvail = useMutation({
    mutationFn: ({ id, value }: { id: number; value: Availability }) => api.patch(`/drivers/${id}/availability`, { availability: value }),
    onSuccess: refresh,
  })
  const remove = useMutation({ mutationFn: (id: number) => api.delete(`/drivers/${id}`), onSuccess: refresh })

  return (
    <>
      <PageHeader title="Drivers" subtitle="Driver profiles. Codes (DRV-001...) are generated automatically."
        actions={<Button onClick={() => setEditing('new')}>+ Add driver</Button>} />
      <ErrorBox error={setAvail.error || remove.error} />
      <Card actions={<>
        <input className={`${inputCls} w-56`} placeholder="Search name, code, phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={`${inputCls} w-40`} value={availability} onChange={(e) => setAvailability(e.target.value)}>
          <option value="">All availability</option><option value="available">Available</option><option value="busy">Busy</option><option value="unavailable">Unavailable</option>
        </select>
      </>} title="All drivers">
        {drivers.isLoading ? <Loading /> : drivers.error ? <ErrorBox error={drivers.error} /> : !drivers.data?.length ? <Empty text="No drivers found." /> : (
          <Table head={['Code', 'Name', 'Phone', 'Vehicle', 'Availability', 'Workload', 'Completion', 'Account', 'Actions']}>
            {drivers.data.map((d) => (
              <tr key={d.id} className="hover:bg-slate-50">
                <td className={`${td} font-medium`}>{d.code}</td>
                <td className={td}>{d.name}<div className="text-xs text-slate-400">{d.license_no ?? 'no licence no.'}</div></td>
                <td className={td}>{d.phone ?? '-'}</td>
                <td className={td}>{d.vehicle ? `${d.vehicle.plate_number} (${d.vehicle.capacity_kg} kg)` : <span className="text-slate-400">none</span>}</td>
                <td className={td}>
                  <select className="rounded-md border border-slate-300 px-2 py-1 text-xs" value={d.availability}
                    onChange={(e) => setAvail.mutate({ id: d.id, value: e.target.value as Availability })}>
                    <option value="available">Available</option><option value="busy">Busy</option><option value="unavailable">Unavailable</option>
                  </select>
                </td>
                <td className={td}>{d.current_workload} open</td>
                <td className={td}>{(d.completion_rate * 100).toFixed(0)}%</td>
                <td className={td}>{d.user_id ? <Badge tone="green">Linked</Badge> : <Button size="sm" variant="secondary" onClick={() => setAccountFor(d)}>Create login</Button>}</td>
                <td className={td}>
                  <div className="flex gap-1">
                    <Button size="sm" variant="secondary" onClick={() => setEditing(d)}>Edit</Button>
                    <Button size="sm" variant="ghost" className="text-red-600" onClick={() => confirm(`Delete ${d.name}?`) && remove.mutate(d.id)}>Delete</Button>
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {editing && <DriverForm driver={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={refresh} />}
      {accountFor && <CreateAccount driver={accountFor} onClose={() => setAccountFor(null)} onSaved={refresh} />}
    </>
  )
}

function DriverForm({ driver, onClose, onSaved }: { driver: Driver | null; onClose: () => void; onSaved: () => void }) {
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: async () => (await api.get<Vehicle[]>('/vehicles')).data })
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
    <Modal open title={driver ? `Edit ${driver.code}` : 'Add driver'} onClose={onClose}>
      <form onSubmit={submit} className="grid grid-cols-2 gap-3">
        <div className="col-span-2"><Field label="Full name"><input className={inputCls} required minLength={2} value={f.name} onChange={set('name')} /></Field></div>
        <Field label="Phone"><input className={inputCls} value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Licence no."><input className={inputCls} value={f.license_no} onChange={set('license_no')} /></Field>
        <Field label="Joining date"><input className={inputCls} type="date" value={f.joining_date} onChange={set('joining_date')} /></Field>
        <Field label="Vehicle">
          <select className={inputCls} value={f.vehicle_id} onChange={set('vehicle_id')}>
            <option value="">No vehicle</option>
            {vehicles.data?.map((v) => <option key={v.id} value={v.id}>{v.plate_number} - {v.vehicle_type}</option>)}
          </select>
        </Field>
        <Field label="Last latitude" hint="Used for distance in ML suggestions"><input className={inputCls} type="number" step="any" value={f.last_latitude} onChange={set('last_latitude')} /></Field>
        <Field label="Last longitude"><input className={inputCls} type="number" step="any" value={f.last_longitude} onChange={set('last_longitude')} /></Field>
        <div className="col-span-2"><ErrorBox error={save.error} /></div>
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>Save</Button>
        </div>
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
    <Modal open title={`Driver app login for ${driver.name}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-3">
        <Field label="Email"><input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password" hint="Min 8 chars, upper + lower case and a digit."><input className={inputCls} type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <ErrorBox error={save.error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>Create account</Button>
        </div>
      </form>
    </Modal>
  )
}
