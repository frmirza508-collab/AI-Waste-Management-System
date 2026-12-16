import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2, Truck } from 'lucide-react'
import { useState } from 'react'

import { api } from '../api/client'
import type { Driver, Vehicle } from '../api/types'
import {
  Badge, Button, Card, Code, EmptyState, ErrorBox, Field, FormActions, IconButton, inputCls, Loading, Modal, PageHeader,
  SearchInput, Table, td, Toolbar, tr,
} from '../components/ui'
import { label } from '../lib/format'

const STATUS_TONE: Record<string, 'green' | 'yellow' | 'gray'> = { active: 'green', maintenance: 'yellow', retired: 'gray' }

export default function Vehicles() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null)
  const vehicles = useQuery({ queryKey: ['vehicles', search], queryFn: async () => (await api.get<Vehicle[]>(`/vehicles?search=${encodeURIComponent(search)}`)).data })
  const drivers = useQuery({ queryKey: ['drivers', ''], queryFn: async () => (await api.get<Driver[]>('/drivers')).data })
  const remove = useMutation({ mutationFn: (id: number) => api.delete(`/vehicles/${id}`), onSuccess: () => qc.invalidateQueries() })
  const driverOf = (id: number) => drivers.data?.find((d) => d.vehicle_id === id)
  const count = vehicles.data?.length ?? 0

  return (
    <>
      <PageHeader title="Vehicles" subtitle="Collection vehicles and the driver each one is assigned to."
        actions={<Button icon={Plus} onClick={() => setEditing('new')}>Add vehicle</Button>} />
      <ErrorBox error={remove.error} />
      <Card flush>
        {(count > 0 || search) && (
          <Toolbar>
            <SearchInput label="Search plate or type" className="w-full sm:w-64" value={search} onChange={(e) => setSearch(e.target.value)} />
            {vehicles.data && <span className="num ml-auto text-[13px] text-slate-600">{count} vehicle{count === 1 ? '' : 's'}</span>}
          </Toolbar>
        )}
        {vehicles.isLoading ? <Loading text="Loading vehicles" />
          : vehicles.error ? <div className="p-4"><ErrorBox error={vehicles.error} onRetry={() => vehicles.refetch()} /></div>
          : !count ? (
            search ? <EmptyState title="No vehicles match this search" />
              : <EmptyState icon={Truck} title="No vehicles yet. Add the first one"
                  text="Register each collection vehicle with its plate and capacity, then assign it to a driver."
                  action={<Button icon={Plus} onClick={() => setEditing('new')}>Add vehicle</Button>} />
          ) : (
            <Table caption="Vehicles" head={['Plate', 'Type', 'Capacity', 'Status', 'Driver', <span key="a" className="sr-only">Actions</span>]}>
              {vehicles.data!.map((v) => {
                const d = driverOf(v.id)
                return (
                  <tr key={v.id} className={tr}>
                    <td className={td}><Code>{v.plate_number}</Code></td>
                    <td className={td}>{v.vehicle_type}</td>
                    <td className={`${td} num`}>{v.capacity_kg.toLocaleString()} kg</td>
                    <td className={td}><Badge tone={STATUS_TONE[v.status] ?? 'gray'}>{label(v.status)}</Badge></td>
                    <td className={td}>{d ? <>{d.name} <span className="text-xs text-slate-500">· <Code>{d.code}</Code></span></> : <span className="text-slate-400">Unassigned</span>}</td>
                    <td className={`${td} text-right`}>
                      <IconButton icon={Pencil} label={`Edit ${v.plate_number}`} onClick={() => setEditing(v)} />
                      <IconButton icon={Trash2} label={`Delete ${v.plate_number}`} className="hover:bg-red-50 hover:text-red-700"
                        onClick={() => confirm(`Delete vehicle ${v.plate_number}?`) && remove.mutate(v.id)} />
                    </td>
                  </tr>
                )
              })}
            </Table>
          )}
      </Card>
      {editing && <VehicleForm vehicle={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => qc.invalidateQueries()} />}
    </>
  )
}

function VehicleForm({ vehicle, onClose, onSaved }: { vehicle: Vehicle | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    plate_number: vehicle?.plate_number ?? '', vehicle_type: vehicle?.vehicle_type ?? 'Compactor Truck',
    capacity_kg: vehicle ? String(vehicle.capacity_kg) : '', status: vehicle?.status ?? 'active',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, capacity_kg: Number(f.capacity_kg) }
      return vehicle ? api.patch(`/vehicles/${vehicle.id}`, body) : api.post('/vehicles', body)
    },
    onSuccess: () => { onSaved(); onClose() },
  })
  return (
    <Modal open title={vehicle ? `Edit ${vehicle.plate_number}` : 'Add vehicle'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="grid gap-4 sm:grid-cols-2">
        <Field label="Plate number"><input className={`${inputCls} font-mono uppercase`} required minLength={3} value={f.plate_number} onChange={set('plate_number')} /></Field>
        <Field label="Type">
          <select className={inputCls} value={f.vehicle_type} onChange={set('vehicle_type')}>
            <option>Compactor Truck</option><option>Mini Truck</option><option>Tipper</option><option>Loader Rickshaw</option><option>Truck</option>
          </select>
        </Field>
        <Field label="Capacity (kg)"><input className={`${inputCls} num`} type="number" min="1" required value={f.capacity_kg} onChange={set('capacity_kg')} /></Field>
        {vehicle && (
          <Field label="Status">
            <select className={inputCls} value={f.status} onChange={set('status')}>
              <option value="active">Active</option><option value="maintenance">Maintenance</option><option value="retired">Retired</option>
            </select>
          </Field>
        )}
        <div className="sm:col-span-2"><ErrorBox error={save.error} /></div>
        <FormActions>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{vehicle ? 'Save changes' : 'Add vehicle'}</Button>
        </FormActions>
      </form>
    </Modal>
  )
}
