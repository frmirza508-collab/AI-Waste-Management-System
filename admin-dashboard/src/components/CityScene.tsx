/**
 * The product's one illustration: a street at collection time.
 *
 * mode "loop"  (login): a truck drives past and each bin empties as it passes, then refills.
 * mode "data"  (dashboard): the bins show the real fill levels passed in, the truck drives in once and parks.
 *                           With no bins it shows empty outlines, never invented numbers.
 */
import { useEffect, useRef } from 'react'

type Bin = { code: string; fill: number; threshold: number }

const W = 800
const H = 360
const KERB = 276 // y of the pavement top, where bins stand
const LOOP_SECONDS = 12

// two rows of buildings: [x, width, height]
const FAR: [number, number, number][] = [
  [0, 70, 150], [64, 54, 196], [112, 80, 128], [186, 46, 214], [226, 92, 160], [312, 60, 232], [366, 84, 140],
  [444, 52, 186], [490, 96, 150], [580, 58, 222], [632, 80, 168], [706, 52, 204], [752, 60, 136],
]
const NEAR: [number, number, number][] = [
  [-10, 96, 96], [80, 70, 132], [146, 110, 84], [250, 64, 118], [308, 120, 92], [422, 72, 140], [488, 104, 100],
  [586, 66, 124], [646, 92, 88], [732, 84, 116],
]

function binColor(fill: number, threshold: number) {
  if (fill >= threshold) return '#ef4444'
  if (fill >= threshold * 0.75) return '#f59e0b'
  return '#38bdf8'
}

export function CityScene({ mode = 'loop', bins = [], className = '' }: { mode?: 'loop' | 'data'; bins?: Bin[]; className?: string }) {
  const loop = mode === 'loop'
  const svg = useRef<SVGSVGElement>(null)
  // pointer parallax (login only): far skyline, near buildings and the street move by different amounts
  useEffect(() => {
    if (!loop || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const onMove = (e: PointerEvent) => {
      const el = svg.current
      if (!el) return
      el.style.setProperty('--px', ((e.clientX / window.innerWidth) - 0.5).toFixed(3))
      el.style.setProperty('--py', ((e.clientY / window.innerHeight) - 0.5).toFixed(3))
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [loop])
  // loop: four bins across the street. data: real bins (max 5) to the right of the parked truck.
  const xs = loop ? [150, 330, 510, 690] : spread(Math.max(bins.length, 3), 250, 740)

  return (
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" className={className} role="img"
      aria-label={loop ? 'Illustration: a collection truck emptying dustbins along a street'
        : bins.length ? `Fill levels of the ${bins.length} fullest dustbins` : 'No dustbins yet'}>
      <defs>
        <linearGradient id="cs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a1530" />
          <stop offset="1" stopColor="#16295a" />
        </linearGradient>
        <clipPath id="cs-bin"><path d="M-17 -46 H17 L14 0 H-14 Z" /></clipPath>
      </defs>

      <rect width={W} height={H} fill="url(#cs-sky)" />
      <g className="cs-depth" style={{ ['--d' as string]: 3 }}>
      <circle cx="652" cy="92" r="46" fill="#fef9c3" opacity="0.1" />
      <circle cx="652" cy="92" r="30" fill="#fef9c3" opacity="0.12" />
      </g>

      <g className="cs-depth" style={{ ['--d' as string]: 8 }}>
      {FAR.map(([x, w, h], i) => (
        <g key={`f${i}`}>
          <rect x={x} y={KERB - h} width={w} height={h} fill="#11214a" />
          {windows(x, KERB - h, w, h, i).map(([wx, wy], j) => (
            <rect key={j} x={wx} y={wy} width="5" height="7" fill="#fde68a" opacity="0.22" />
          ))}
        </g>
      ))}
      </g>
      <g className="cs-depth" style={{ ['--d' as string]: 18 }}>
        {NEAR.map(([x, w, h], i) => <rect key={`n${i}`} x={x} y={KERB - h} width={w} height={h} fill="#172b5c" />)}
      </g>

      {/* pavement and road */}
      <rect y={KERB} width={W} height="12" fill="#1e3a72" />
      <rect y={KERB + 12} width={W} height={H - KERB - 12} fill="#081127" />
      <line x1="0" x2={W} y1="330" y2="330" stroke="#2b4a8a" strokeWidth="3" strokeDasharray="26 20" />

      {xs.map((x, i) => {
        const b = bins[i]
        const empty = !loop && !b
        // loop: start each bin's cycle at the moment the truck reaches it
        const reach = ((x - 70 + 200) / (W + 220)) * LOOP_SECONDS
        return (
          <g key={i} transform={`translate(${x} ${KERB + 4})`}>
            <path d="M-17 -46 H17 L14 0 H-14 Z" fill={empty ? 'none' : '#0f1f45'} stroke={empty ? '#93c5fd' : '#bfdbfe'}
              strokeOpacity={empty ? 0.5 : 0.35} strokeDasharray={empty ? '4 3' : undefined} strokeWidth="1.5" />
            {!empty && (
              <g clipPath="url(#cs-bin)">
                <rect x="-18" y="-46" width="36" height="46" className={loop ? 'cs-bin-cycle' : 'cs-bin-grow'}
                  fill={loop ? '#38bdf8' : binColor(b.fill, b.threshold)}
                  style={loop ? { animationDelay: `${reach - LOOP_SECONDS}s` }
                    : { transform: `scaleY(${Math.min(b.fill, 100) / 100})`, animationDelay: `${0.5 + i * 0.09}s` }} />
              </g>
            )}
            <rect x="-20" y="-51" width="40" height="5" rx="1.5" fill={empty ? 'none' : '#bfdbfe'} stroke={empty ? '#93c5fd' : 'none'}
              strokeOpacity="0.5" strokeDasharray={empty ? '4 3' : undefined} opacity={empty ? 1 : 0.55} />
            {b && (
              <text y="-60" textAnchor="middle" className="cs-label" fill="#e0e7ff" fontSize="13" fontFamily="var(--font-mono)">
                {Math.round(b.fill)}%
              </text>
            )}
          </g>
        )
      })}

      <g className={loop ? 'cs-truck-loop' : 'cs-truck-park'}>
        <Truck />
      </g>
    </svg>
  )
}

function Truck() {
  // drawn facing right, origin at the rear bumper on the road
  return (
    <g transform="translate(0 286)">
      <rect x="0" y="0" width="98" height="40" rx="4" fill="#facc15" />
      <rect x="0" y="22" width="98" height="6" fill="#1d4ed8" />
      <path d="M8 6 h18 M34 6 h18 M60 6 h18" stroke="#bfdbfe" strokeWidth="2" />
      <path d="M100 8 h22 l16 16 v16 h-38 Z" fill="#f8fafc" />
      <path d="M106 12 h14 l11 11 h-25 Z" fill="#16295a" />
      <rect x="0" y="38" width="140" height="6" rx="2" fill="#94a3b8" />
      {[24, 112].map((cx) => (
        <g key={cx} transform={`translate(${cx} 46)`}>
          <circle r="11" fill="#0f172a" />
          <g className="cs-wheel"><circle r="4.5" fill="#94a3b8" /><rect x="-1" y="-9" width="2" height="18" fill="#475569" /></g>
        </g>
      ))}
    </g>
  )
}

function spread(n: number, from: number, to: number) {
  if (n === 1) return [(from + to) / 2]
  return Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1))
}

/** A few lit windows per building, chosen deterministically so the skyline never jumps between renders. */
function windows(x: number, y: number, w: number, h: number, seed: number) {
  const out: [number, number][] = []
  for (let r = 0; r < Math.floor((h - 20) / 22); r++) {
    for (let c = 0; c < Math.floor((w - 10) / 14); c++) {
      if ((r * 7 + c * 3 + seed * 5) % 5 === 0) out.push([x + 8 + c * 14, y + 14 + r * 22])
    }
  }
  return out
}
