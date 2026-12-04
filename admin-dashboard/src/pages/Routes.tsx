import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { api } from '../api/client'
import type { Driver, RouteOut } from '../api/types'
import { BaseMap, CircleMarker, Polyline, Popup, Tooltip } from '../components/MapView'
import { Badge, Button, Card, Empty, ErrorBox, Loading, PageHeader, statusTone, Table, td } from '../components/ui'
import { fmtDateTime } from '../lib/format'

export default function RoutesPage() {
  const qc = useQueryClient()
  const drivers = useQuery({ queryKey: ['drivers', ''], queryFn: async () => (await api.get<Driver[]>('/drivers')).data })
  const routes = useQuery({ queryKey: ['routes'], queryFn: async () => (await api.get<RouteOut[]>('/routes')).data })
  const [selected, setSelected] = useState<number | null>(null)

  const generate = useMutation({
    mutationFn: async (driverId: number) => (await api.post<RouteOut>(`/routes/drivers/${driverId}/generate`)).data,
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['routes'] }); setSelected(r.driver_id) },
  })

  const routeOf = (driverId: number) => routes.data?.find((r) => r.driver_id === driverId)
  const current = selected != null ? routeOf(selected) : undefined

  return (
    <>
      <PageHeader title="Routes" subtitle="Optimised visiting order of each driver's assigned tasks (Google OR-Tools, haversine distances unless a Google Maps key is set)." />
      <ErrorBox error={generate.error} />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Drivers">
          {drivers.isLoading ? <Loading /> : !drivers.data?.length ? <Empty text="No drivers." /> : (
            <ul className="divide-y divide-slate-100">
              {drivers.data.map((d) => {
                const r = routeOf(d.id)
                return (
                  <li key={d.id} className={`flex items-center gap-2 rounded-lg px-2 py-2.5 ${selected === d.id ? 'bg-emerald-50' : ''}`}>
                    <button className="min-w-0 flex-1 text-left" onClick={() => setSelected(d.id)}>
                      <div className="font-medium text-slate-800">{d.name} <span className="text-xs text-slate-400">{d.code}</span></div>
                      <div className="text-xs text-slate-500">
                        {d.current_workload} open task(s) · {r ? `${r.total_distance_km.toFixed(1)} km route` : 'no route yet'}
                      </div>
                    </button>
                    <Badge tone={statusTone[d.availability]}>{d.availability}</Badge>
                    <Button size="sm" variant="secondary" disabled={generate.isPending || d.current_workload === 0} onClick={() => generate.mutate(d.id)}>
                      {r ? 'Re-optimise' : 'Generate'}
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card className="xl:col-span-2" title={current ? `Route for ${current.driver?.name}` : 'Route map'}
          actions={current && <span className="text-sm text-slate-500">{current.total_distance_km.toFixed(2)} km round trip · {current.distance_source} · {fmtDateTime(current.created_at)}</span>}>
          {!current ? <Empty text="Select a driver with a generated route, or click Generate." /> : (
            <>
              <BaseMap height={440} fitTo={[[current.start_latitude, current.start_longitude], ...current.stops.map((s) => [s.latitude, s.longitude] as [number, number])]}>
                <Polyline
                  positions={[[current.start_latitude, current.start_longitude], ...current.stops.map((s) => [s.latitude, s.longitude] as [number, number]), [current.start_latitude, current.start_longitude]]}
                  pathOptions={{ color: '#0ea5e9', weight: 4, opacity: 0.8 }}
                />
                <CircleMarker center={[current.start_latitude, current.start_longitude]} radius={9} pathOptions={{ color: '#fff', weight: 2, fillColor: '#0f172a', fillOpacity: 1 }}>
                  <Tooltip permanent direction="top">Start</Tooltip>
                </CircleMarker>
                {current.stops.map((s) => (
                  <CircleMarker key={s.sequence} center={[s.latitude, s.longitude]} radius={10} pathOptions={{ color: '#fff', weight: 2, fillColor: '#10b981', fillOpacity: 1 }}>
                    <Tooltip permanent direction="center" className="!border-0 !bg-transparent !p-0 !text-xs !font-bold !text-white !shadow-none">{s.sequence}</Tooltip>
                    <Popup>Stop {s.sequence}: {s.dustbin?.code}<br />{s.dustbin?.location}</Popup>
                  </CircleMarker>
                ))}
              </BaseMap>
              <div className="mt-4">
                <Table head={['Stop', 'Dustbin', 'Location', 'Task', 'Leg distance']}>
                  {current.stops.map((s) => (
                    <tr key={s.sequence}>
                      <td className={`${td} font-bold`}>{s.sequence}</td>
                      <td className={td}>{s.dustbin?.code}</td>
                      <td className={td}>{s.dustbin?.location}</td>
                      <td className={td}>#{s.task_id}</td>
                      <td className={td}>{s.distance_from_prev_km.toFixed(2)} km</td>
                    </tr>
                  ))}
                </Table>
              </div>
            </>
          )}
        </Card>
      </div>
    </>
  )
}
