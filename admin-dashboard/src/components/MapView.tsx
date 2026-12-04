import { useEffect, type ReactNode } from 'react'
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet'

import type { Dustbin } from '../api/types'

const LAHORE: [number, number] = [31.5204, 74.3587]

export function fillColor(fill: number, threshold: number) {
  if (fill >= threshold) return '#dc2626'
  if (fill >= threshold * 0.6) return '#f59e0b'
  return '#10b981'
}

/** Zooms the map so that all given points are visible (runs again when the points change). */
function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap()
  const key = JSON.stringify(points)
  useEffect(() => {
    map.invalidateSize() // the container may have changed size after mounting
    if (points.length > 1) map.fitBounds(points, { padding: [30, 30], maxZoom: 15 })
    else if (points.length === 1) map.setView(points[0], 14)
  }, [map, key])
  return null
}

/** OpenStreetMap base map (no API key needed). Scroll-wheel zoom is off so the page scrolls normally. */
export function BaseMap({ center = LAHORE, zoom = 12, children, height = 420, fitTo = [] }:
  { center?: [number, number]; zoom?: number; children?: ReactNode; height?: number; fitTo?: [number, number][] }) {
  return (
    <div style={{ height }}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom={false}>
        <FitBounds points={fitTo} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {children}
      </MapContainer>
    </div>
  )
}

export function DustbinMap({ bins, threshold, height }: { bins: Dustbin[]; threshold: number; height?: number }) {
  const located = bins.filter((b) => b.latitude != null && b.longitude != null)
  return (
    <BaseMap height={height} fitTo={located.map((b) => [b.latitude!, b.longitude!] as [number, number])}>
      {located.map((b) => (
        <CircleMarker
          key={b.id}
          center={[b.latitude!, b.longitude!]}
          radius={b.needs_collection ? 11 : 8}
          pathOptions={{ color: '#ffffff', weight: 2, fillColor: b.status === 'inactive' ? '#94a3b8' : fillColor(b.fill_percentage, threshold), fillOpacity: 0.9 }}
        >
          <Popup>
            <strong>{b.code}</strong>
            <br />
            {b.location}
            <br />
            Fill: {b.fill_percentage.toFixed(0)}% {b.needs_collection ? '(needs collection)' : ''}
          </Popup>
        </CircleMarker>
      ))}
    </BaseMap>
  )
}

export { CircleMarker, Polyline, Popup, Tooltip }
