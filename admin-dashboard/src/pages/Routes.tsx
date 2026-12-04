import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { api } from '../api/client'
import type { Driver, RouteOut } from '../api/types'
import { AppMap, MAP_PROVIDER, type MapMarker } from '../components/MapView'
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

  let markers: MapMarker[] = []
  let line: [number, number][] = []
  if (current) {
    const start: [number, number] = [current.start_latitude, current.start_longitude]
    markers = [
      { id: 'start', lat: start[0], lng: start[1], color: '#0f172a', size: 22, label: 'S', popup: <strong>Start point</strong> },
      ...current.stops.map((s) => ({
        id: s.sequence, lat: s.latitude, lng: s.longitude, color: '#10b981', size: 22, label: String(s.sequence),
        popup: <>Stop {s.sequence}: {s.dustbin?.code}<br />{s.dustbin?.location}</>,
      })),
    ]
    // road path from Google when the backend has a key, otherwise straight lines between the stops
    line = current.path.length ? current.path : [start, ...current.stops.map((s) => [s.latitude, s.longitude] as [number, number]), start]
  }

  return (
    <>
      <PageHeader title="Routes" subtitle={`Optimised visiting order of each driver's assigned tasks (Google OR-Tools). Map: ${MAP_PROVIDER}.`} />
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
          actions={current && <span className="text-sm text-slate-500">{current.total_distance_km.toFixed(2)} km round trip · {current.distance_source === 'google' ? 'Google road distance' : 'straight-line (haversine)'} · {fmtDateTime(current.created_at)}</span>}>
          {!current ? <Empty text="Select a driver with a generated route, or click Generate." /> : (
            <>
              <AppMap height={440} markers={markers} lines={[{ points: line, color: '#0ea5e9' }]} />
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-600">
                {current.google_maps_url && (
                  <a href={current.google_maps_url} target="_blank" rel="noreferrer"
                    className="rounded-lg bg-sky-600 px-3 py-1.5 font-medium text-white hover:bg-sky-700">Open in Google Maps</a>
                )}
                {current.duration_minutes != null && <span>Driving time (Google): ~{Math.round(current.duration_minutes)} min</span>}
                {!current.path.length && <span className="text-slate-400">Straight lines shown; road path needs a Google Maps key on the backend.</span>}
              </div>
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
