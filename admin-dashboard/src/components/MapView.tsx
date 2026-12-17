/**
 * One map component for the whole dashboard.
 * - VITE_GOOGLE_MAPS_API_KEY set  -> Google Maps (Maps JavaScript API)
 * - no key                        -> Leaflet + OpenStreetMap (free, no key)
 * Pages only pass markers and lines, so they do not care which provider is used.
 * `searchable` adds a place search box: Google Places with a key, OpenStreetMap (Nominatim) without one.
 */
import { AdvancedMarker, AdvancedMarkerAnchorPoint, APIProvider, InfoWindow, Map as GMap, useMap as useGoogleMap, useMapsLibrary } from '@vis.gl/react-google-maps'
import { Loader2, MapPin, Search } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'

import type { Driver, Dustbin } from '../api/types'
import { fmtAgo, label, toDate } from '../lib/format'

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
  searchable?: boolean // show a place search box over the map
  onSearchPick?: (lat: number, lng: number, label: string) => void // a search result was chosen
}

type Focus = { lat: number; lng: number; label: string }
type Hit = { id: string; label: string; sub?: string; resolve: () => Promise<{ lat: number; lng: number }> }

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

function LeafletFocus({ focus }: { focus: Focus | null }) {
  const map = useMap()
  useEffect(() => { if (focus) map.flyTo([focus.lat, focus.lng], 16, { duration: 1.2 }) }, [map, focus])
  return focus ? (
    <CircleMarker center={[focus.lat, focus.lng]} radius={10} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#facc15', fillOpacity: 1 }}>
      <Tooltip direction="top" offset={[0, -10]}>{focus.label}</Tooltip>
    </CircleMarker>
  ) : null
}

/** OpenStreetMap search (Nominatim). Its usage policy allows searches on submit, not on every keystroke. */
async function searchOsm(q: string): Promise<Hit[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=${encodeURIComponent(q)}`
  const res = await fetch(url, { headers: { 'Accept-Language': 'en' } })
  if (!res.ok) throw new Error('Search is not available right now')
  const rows: { place_id: number; display_name: string; lat: string; lon: string }[] = await res.json()
  return rows.map((r) => {
    const [first, ...rest] = r.display_name.split(', ')
    return { id: String(r.place_id), label: first, sub: rest.join(', '), resolve: async () => ({ lat: Number(r.lat), lng: Number(r.lon) }) }
  })
}

function LeafletMapView({ markers, lines = [], height = 420, autoFit = true, center = LAHORE, onPick, searchable, onSearchPick }: MapProps) {
  const [focus, setFocus] = useState<Focus | null>(null)
  return (
    <div className="relative" style={{ height }}>
      {searchable && (
        <MapSearchBox live={false} search={searchOsm} provider="OpenStreetMap"
          onSelect={(f) => { setFocus(f); onPick?.(f.lat, f.lng); onSearchPick?.(f.lat, f.lng, f.label) }} />
      )}
      {/* scroll-wheel zoom is off so the page still scrolls normally */}
      <MapContainer center={center} zoom={13} scrollWheelZoom={false}>
        <LeafletFocus focus={focus} />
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

function GoogleFocus({ focus }: { focus: Focus | null }) {
  const map = useGoogleMap()
  useEffect(() => {
    if (!map || !focus) return
    map.panTo({ lat: focus.lat, lng: focus.lng })
    map.setZoom(16)
  }, [map, focus])
  return focus ? (
    <AdvancedMarker position={{ lat: focus.lat, lng: focus.lng }} title={focus.label}>
      <MapPin className="size-8 fill-sun-400 text-night-950 drop-shadow" aria-hidden />
    </AdvancedMarker>
  ) : null
}

/** Google Places autocomplete (Places API "New"). Needs the Places API enabled for the key. */
function GoogleSearchBox({ onSelect }: { onSelect: (f: Focus) => void }) {
  const places = useMapsLibrary('places')
  const token = useRef<unknown>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lib = places as any
  const search = async (q: string): Promise<Hit[]> => {
    if (!lib) return []
    token.current ??= new lib.AutocompleteSessionToken()
    const { suggestions } = await lib.AutocompleteSuggestion.fetchAutocompleteSuggestions({ input: q, sessionToken: token.current })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (suggestions as any[]).filter((x) => x.placePrediction).map((x) => {
      const pp = x.placePrediction
      return {
        id: pp.placeId,
        label: pp.mainText?.text ?? pp.text.text,
        sub: pp.secondaryText?.text,
        resolve: async () => {
          const place = pp.toPlace()
          await place.fetchFields({ fields: ['location'] })
          token.current = null // a session ends when a place is chosen
          return { lat: place.location.lat(), lng: place.location.lng() }
        },
      }
    })
  }
  return <MapSearchBox live search={search} provider="Google" onSelect={onSelect} />
}

function GoogleMapView({ markers, lines = [], height = 420, autoFit = true, center = LAHORE, onPick, searchable, onSearchPick }: MapProps) {
  const [open, setOpen] = useState<MapMarker | null>(null)
  const [focus, setFocus] = useState<Focus | null>(null)
  return (
    <div className="relative" style={{ height }}>
      <APIProvider apiKey={GOOGLE_MAPS_KEY}>
        {searchable && <GoogleSearchBox onSelect={(f) => { setFocus(f); onPick?.(f.lat, f.lng); onSearchPick?.(f.lat, f.lng, f.label) }} />}
        <GMap
          mapId={GOOGLE_MAP_ID}
          defaultCenter={{ lat: center[0], lng: center[1] }}
          defaultZoom={13}
          gestureHandling="cooperative"
          onClick={(e) => { const p = e.detail.latLng; if (onPick && p) onPick(p.lat, p.lng) }}
        >
          {autoFit && !focus && <GoogleFit points={allPoints(markers, lines)} />}
          <GoogleFocus focus={focus} />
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

// ---------------- place search box (both providers) ----------------
function MapSearchBox({ search, live, provider, onSelect }:
  { search: (q: string) => Promise<Hit[]>; live: boolean; provider: string; onSelect: (f: Focus) => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const seq = useRef(0)

  const run = async (text: string) => {
    if (text.trim().length < 3) { setHits(null); return }
    const n = ++seq.current
    setBusy(true); setError('')
    try {
      const r = await search(text.trim())
      if (n === seq.current) setHits(r)
    } catch (e) {
      if (n === seq.current) { setHits([]); setError(e instanceof Error ? e.message : 'Search failed') }
    } finally {
      if (n === seq.current) setBusy(false)
    }
  }

  // live suggestions (Google) wait for a pause in typing
  useEffect(() => {
    if (!live) return
    const t = setTimeout(() => run(q), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, live])

  const pick = async (h: Hit) => {
    setBusy(true)
    try {
      const p = await h.resolve()
      onSelect({ ...p, label: h.label })
      setQ(h.label); setHits(null)
    } catch {
      setError('Could not load that place')
    } finally {
      setBusy(false)
    }
  }

  // not a <form>: the box often sits inside another form (the dustbin dialog), so Enter is handled here
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && hits) { e.preventDefault(); e.stopPropagation(); setHits(null); return }
    if (e.key !== 'Enter') return
    e.preventDefault()
    e.stopPropagation()
    if (live && hits?.length) pick(hits[0])
    else run(q)
  }

  return (
    <div className="absolute inset-x-2 top-2 z-[1000] sm:right-auto sm:w-80">
      <div role="search" className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 shadow-lg shadow-night-950/10 backdrop-blur focus-within:border-brand-500">
        {busy ? <Loader2 className="size-4 shrink-0 animate-spin text-brand-600" aria-hidden /> : <Search className="size-4 shrink-0 text-slate-400" aria-hidden />}
        <input value={q} onChange={(e) => { setQ(e.target.value); if (!live) setHits(null) }}
          placeholder={live ? 'Search any place' : 'Search a place, then press Enter'} aria-label={`Search places (${provider})`}
          onKeyDown={onKey} enterKeyHint="search"
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400" />
      </div>
      {(hits || error) && (
        <ul role="listbox" className="mt-1 max-h-64 overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl animate-rise">
          {error && <li className="px-3 py-2 text-sm text-red-700">{error}</li>}
          {hits?.length === 0 && !error && <li className="px-3 py-2 text-sm text-slate-500">No places found for "{q}"</li>}
          {hits?.map((h) => (
            <li key={h.id} role="option" aria-selected={false}>
              <button type="button" onClick={() => pick(h)} className="flex w-full cursor-pointer items-start gap-2 px-3 py-2 text-left hover:bg-brand-50">
                <MapPin className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-900">{h.label}</span>
                  {h.sub && <span className="block truncate text-xs text-slate-500">{h.sub}</span>}
                </span>
              </button>
            </li>
          ))}
          <li className="px-3 pb-1 pt-1.5 text-[11px] text-slate-400">Results from {provider}</li>
        </ul>
      )}
    </div>
  )
}

// ---------------- dustbin map (dashboard + dustbins page) ----------------
export function fillColor(fill: number, threshold: number) {
  if (fill >= threshold) return '#dc2626'
  if (fill >= threshold * 0.6) return '#f59e0b'
  return '#1d4ed8'
}

export function DustbinMap({ bins, threshold, height }: { bins: Dustbin[]; threshold: number; height?: number }) {
  return <AppMap markers={binMarkers(bins, threshold)} height={height} searchable />
}

function binMarkers(bins: Dustbin[], threshold: number): MapMarker[] {
  return bins
    .filter((b) => b.latitude != null && b.longitude != null)
    .map((b) => ({
      id: `bin-${b.id}`,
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
}

// ---------------- live map: dustbins and drivers together (dashboard) ----------------
/** A driver's position counts as live when the app sent it in the last 10 minutes. */
export const LIVE_MINUTES = 10
export const DRIVER_LIVE = '#eab308'
export const DRIVER_STALE = '#94a3b8'

export function driverIsLive(d: Driver): boolean {
  return !!d.last_location_at && Date.now() - toDate(d.last_location_at).getTime() < LIVE_MINUTES * 60_000
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')
}

export function LiveMap({ bins, drivers, threshold, height }:
  { bins: Dustbin[]; drivers: Driver[]; threshold: number; height?: number }) {
  const driverMarkers: MapMarker[] = drivers
    .filter((d) => d.last_latitude != null && d.last_longitude != null)
    .map((d) => {
      const live = driverIsLive(d)
      return {
        id: `driver-${d.id}`,
        lat: d.last_latitude!,
        lng: d.last_longitude!,
        size: 28,
        color: live ? DRIVER_LIVE : DRIVER_STALE,
        label: initials(d.name),
        popup: (
          <>
            <strong>{d.name}</strong>{d.code ? ` (${d.code})` : ''}<br />
            {label(d.availability)}{d.vehicle ? ` · ${d.vehicle.plate_number}` : ''}<br />
            {d.last_location_at ? `Location ${fmtAgo(d.last_location_at)}${live ? '' : ' (not live)'}` : 'Location time unknown'}<br />
            {d.phone && <>{d.phone}<br /></>}
            <a href={googleMapsPlaceUrl(d.last_latitude!, d.last_longitude!)} target="_blank" rel="noreferrer">Open in Google Maps</a>
          </>
        ),
      }
    })
  return <AppMap markers={[...binMarkers(bins, threshold), ...driverMarkers]} height={height} searchable />
}
