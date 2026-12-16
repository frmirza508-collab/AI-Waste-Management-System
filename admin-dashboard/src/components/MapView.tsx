/**
 * One map component for the whole dashboard.
 * - VITE_GOOGLE_MAPS_API_KEY set  -> Google Maps (Maps JavaScript API)
 * - no key                        -> Leaflet + OpenStreetMap (free, no key)
 * Pages only pass markers and lines, so they do not care which provider is used.
 */
import { AdvancedMarker, AdvancedMarkerAnchorPoint, APIProvider, InfoWindow, Map as GMap, useMap as useGoogleMap } from '@vis.gl/react-google-maps'
import { useEffect, useState, type ReactNode } from 'react'
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'

import type { Dustbin } from '../api/types'

export const GOOGLE_MAPS_KEY: string = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? ''
export const MAP_PROVIDER = GOOGLE_MAPS_KEY ? 'Google Maps' : 'OpenStreetMap'
const GOOGLE_MAP_ID: string = import.meta.env.VITE_GOOGLE_MAP_ID || 'DEMO_MAP_ID' // needed for AdvancedMarker

export const LAHORE: [number, number] = [31.5204, 74.3587]
type LatLng = [number, number]

export interface MapMarker {
  id: string | number
  lat: number
  lng: number
  color: string
  size?: number // diameter in pixels
  label?: string // short text inside the dot (e.g. stop number)
  popup?: ReactNode // shown when the marker is clicked
}
export interface MapLine { points: LatLng[]; color: string }

interface MapProps {
  markers: MapMarker[]
  lines?: MapLine[]
  height?: number
  autoFit?: boolean // zoom to show all markers and lines
  center?: LatLng
  onPick?: (lat: number, lng: number) => void // click on the map to pick a location
}

export function AppMap(props: MapProps) {
  return GOOGLE_MAPS_KEY ? <GoogleMapView {...props} /> : <LeafletMapView {...props} />
}

/** Link that opens a place in Google Maps (works without an API key). */
export function googleMapsPlaceUrl(lat: number, lng: number) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
}

function allPoints(markers: MapMarker[], lines: MapLine[]): LatLng[] {
  return [...markers.map((m) => [m.lat, m.lng] as LatLng), ...lines.flatMap((l) => l.points)]
}

// ---------------- Leaflet / OpenStreetMap ----------------
function LeafletFit({ points }: { points: LatLng[] }) {
  const map = useMap()
  const key = JSON.stringify(points)
  useEffect(() => {
    map.invalidateSize() // the container may have changed size after mounting
    if (points.length > 1) map.fitBounds(points, { padding: [30, 30], maxZoom: 15 })
    else if (points.length === 1) map.setView(points[0], 14)
  }, [map, key])
  return null
}

function LeafletClicks({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) })
  return null
}

function LeafletMapView({ markers, lines = [], height = 420, autoFit = true, center = LAHORE, onPick }: MapProps) {
  return (
    <div style={{ height }}>
      {/* scroll-wheel zoom is off so the page still scrolls normally */}
      <MapContainer center={center} zoom={13} scrollWheelZoom={false}>
        <LeafletFit points={autoFit ? allPoints(markers, lines) : []} />
        {onPick && <LeafletClicks onPick={onPick} />}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {lines.map((l, i) => <Polyline key={i} positions={l.points} pathOptions={{ color: l.color, weight: 4, opacity: 0.8 }} />)}
        {markers.map((m) => (
          <CircleMarker key={m.id} center={[m.lat, m.lng]} radius={(m.size ?? 16) / 2}
            pathOptions={{ color: '#ffffff', weight: 2, fillColor: m.color, fillOpacity: 0.95 }}>
            {m.label && (
              <Tooltip permanent direction="center" className="!border-0 !bg-transparent !p-0 !text-xs !font-bold !text-white !shadow-none">
                {m.label}
              </Tooltip>
            )}
            {m.popup && <Popup>{m.popup}</Popup>}
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}

// ---------------- Google Maps ----------------
function GoogleFit({ points }: { points: LatLng[] }) {
  const map = useGoogleMap()
  const key = JSON.stringify(points)
  useEffect(() => {
    if (!map || points.length === 0) return
    if (points.length === 1) {
      map.setCenter({ lat: points[0][0], lng: points[0][1] })
      map.setZoom(14)
      return
    }
    const bounds = new google.maps.LatLngBounds()
    points.forEach(([lat, lng]) => bounds.extend({ lat, lng }))
    map.fitBounds(bounds, 40)
  }, [map, key])
  return null
}

function GooglePolyline({ line }: { line: MapLine }) {
  const map = useGoogleMap()
  const key = JSON.stringify(line)
  useEffect(() => {
    if (!map) return
    const poly = new google.maps.Polyline({
      path: line.points.map(([lat, lng]) => ({ lat, lng })),
      strokeColor: line.color, strokeWeight: 4, strokeOpacity: 0.8, map,
    })
    return () => poly.setMap(null)
  }, [map, key])
  return null
}

function GoogleMapView({ markers, lines = [], height = 420, autoFit = true, center = LAHORE, onPick }: MapProps) {
  const [open, setOpen] = useState<MapMarker | null>(null)
  return (
    <div style={{ height }}>
      <APIProvider apiKey={GOOGLE_MAPS_KEY}>
        <GMap
          mapId={GOOGLE_MAP_ID}
          defaultCenter={{ lat: center[0], lng: center[1] }}
          defaultZoom={13}
          gestureHandling="cooperative"
          onClick={(e) => { const p = e.detail.latLng; if (onPick && p) onPick(p.lat, p.lng) }}
        >
          {autoFit && <GoogleFit points={allPoints(markers, lines)} />}
          {lines.map((l, i) => <GooglePolyline key={i} line={l} />)}
          {markers.map((m) => (
            <AdvancedMarker key={m.id} position={{ lat: m.lat, lng: m.lng }} anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
              onClick={() => m.popup && setOpen(m)}>
              <div style={{
                width: m.size ?? 16, height: m.size ?? 16, borderRadius: '50%', background: m.color, border: '2px solid #fff',
                boxShadow: '0 1px 3px rgba(0,0,0,.4)', color: '#fff', fontSize: 11, fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>{m.label}</div>
            </AdvancedMarker>
          ))}
          {open && (
            <InfoWindow position={{ lat: open.lat, lng: open.lng }} onCloseClick={() => setOpen(null)}>
              <div className="text-sm text-slate-800">{open.popup}</div>
            </InfoWindow>
          )}
        </GMap>
      </APIProvider>
    </div>
  )
}

// ---------------- dustbin map (dashboard + dustbins page) ----------------
export function fillColor(fill: number, threshold: number) {
  if (fill >= threshold) return '#dc2626'
  if (fill >= threshold * 0.6) return '#f59e0b'
  return '#047857'
}

export function DustbinMap({ bins, threshold, height }: { bins: Dustbin[]; threshold: number; height?: number }) {
  const markers: MapMarker[] = bins
    .filter((b) => b.latitude != null && b.longitude != null)
    .map((b) => ({
      id: b.id,
      lat: b.latitude!,
      lng: b.longitude!,
      size: b.needs_collection ? 22 : 16,
      color: b.status === 'inactive' ? '#94a3b8' : fillColor(b.fill_percentage, threshold),
      popup: (
        <>
          <strong>{b.code}</strong><br />
          {b.location}<br />
          Fill: {b.fill_percentage.toFixed(0)}% {b.needs_collection ? '(needs collection)' : ''}<br />
          <a href={googleMapsPlaceUrl(b.latitude!, b.longitude!)} target="_blank" rel="noreferrer">Open in Google Maps</a>
        </>
      ),
    }))
  return <AppMap markers={markers} height={height} />
}
