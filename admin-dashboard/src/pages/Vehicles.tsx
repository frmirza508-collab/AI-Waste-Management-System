import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { api } from '../api/client'
import type { Driver, Vehicle } from '../api/types'
import { Badge, Button, Card, Empty, ErrorBox, Field, inputCls, Loading, Modal, PageHeader, Table, td } from '../components/ui'

const STATUS_TONE: Record<string, 'green' | 'yellow' | 'gray'> = { active: 'green', maintenance: 'yellow', retired: 'gray' }

export default function Vehicles() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null)
  const vehicles = useQuery({ queryKey: ['vehicles', search], queryFn: async () => (await api.get<Vehicle[]>(`/vehicles?search=${encodeURIComponent(search)}`)).data })
  const drivers = useQuery({ queryKey: ['drivers', ''], queryFn: async () => (await api.get<Driver[]>('/drivers')).data })
  const remove = useMutation({ mutationFn: (id: number) => api.delete(`/vehicles/${id}`), onSuccess: () => qc.invalidateQueries() })
  const driverOf = (id: number) => drivers.data?.find((d) => d.vehicle_id === id)

  return (
    <>
      <PageHeader title="Vehicles" subtitle="Collection vehicles. Capacity is used by the ML allocation model."
        actions={<Button onClick={() => setEditing('new')}>+ Add vehicle</Button>} />
      <ErrorBox error={remove.error} />
      <Card title="Fleet" actions={<input className={`${inputCls} w-56`} placeholder="Search plate or type" value={search} onChange={(e) => setSearch(e.target.value)} />}>
        {vehicles.isLoading ? <Loading /> : vehicles.error ? <ErrorBox error={vehicles.error} /> : !vehicles.data?.length ? <Empty text="No vehicles yet." /> : (
          <Table head={['Plate', 'Type', 'Capacity', 'Status', 'Driver', 'Actions']}>
            {vehicles.data.map((v) => (
              <tr key={v.id} className="hover:bg-slate-50">
                <td className={`${td} font-medium`}>{v.plate_number}</td>
                <td className={td}>{v.vehicle_type}</td>
                <td className={td}>{v.capacity_kg} kg</td>
                <td className={td}><Badge tone={STATUS_TONE[v.status] ?? 'gray'}>{v.status}</Badge></td>
                <td className={td}>{driverOf(v.id)?.name ?? <span className="text-slate-400">unassigned</span>}</td>
                <td className={td}>
                  <div className="flex gap-1">
                    <Button size="sm" variant="secondary" onClick={() => setEditing(v)}>Edit</Button>
                    <Button size="sm" variant="ghost" className="text-red-600" onClick={() => confirm(`Delete ${v.plate_number}?`) && remove.mutate(v.id)}>Delete</Button>
                  </div>
                </td>
              </tr>
            ))}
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
    capacity_kg: String(vehicle?.capacity_kg ?? 1000), status: vehicle?.status ?? 'active',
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
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="grid grid-cols-2 gap-3">
        <Field label="Plate number"><input className={inputCls} required minLength={3} value={f.plate_number} onChange={set('plate_number')} /></Field>
        <Field label="Type">
          <select className={inputCls} value={f.vehicle_type} onChange={set('vehicle_type')}>
            <option>Compactor Truck</option><option>Mini Truck</option><option>Tipper</option><option>Loader Rickshaw</option><option>Truck</option>
          </select>
        </Field>
        <Field label="Capacity (kg)"><input className={inputCls} type="number" min="1" required value={f.capacity_kg} onChange={set('capacity_kg')} /></Field>
        {vehicle && (
          <Field label="Status">
            <select className={inputCls} value={f.status} onChange={set('status')}>
              <option value="active">Active</option><option value="maintenance">Maintenance</option><option value="retired">Retired</option>
            </select>
          </Field>
        )}
        <div className="col-span-2"><ErrorBox error={save.error} /></div>
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>Save</Button>
        </div>
      </form>
    </Modal>
  )
}
