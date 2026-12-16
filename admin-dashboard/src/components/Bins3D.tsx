import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'

/**
 * A 3D view of real dustbins, built from CSS 3D transforms (no WebGL, no extra library).
 * Each bin is a glass box; the coloured block inside is its current simulated fill level.
 * Drag to turn the yard. It turns slowly by itself until someone drags it (not with reduced motion).
 */
export type Bin3D = { id: number; code: string; location: string; fill: number; threshold: number }

const W = 46 // bin footprint
const H = 120 // bin height at 100%
const GAP = 92 // grid pitch
const COLS = 4

const TONES = {
  ok: { top: '#7dd3fc', side: '#38bdf8', dark: '#0284c7' },
  filling: { top: '#fcd34d', side: '#f59e0b', dark: '#b45309' },
  full: { top: '#fca5a5', side: '#ef4444', dark: '#b91c1c' },
}

function tone(b: Bin3D) {
  if (b.fill >= b.threshold) return TONES.full
  if (b.fill >= b.threshold * 0.75) return TONES.filling
  return TONES.ok
}

export function Bins3D({ bins }: { bins: Bin3D[] }) {
  const items = bins.slice(0, 12)
  const rows = Math.ceil(items.length / COLS)
  const cols = Math.min(items.length, COLS)
  const [angle, setAngle] = useState(-35)
  const [grown, setGrown] = useState(false)
  const [hover, setHover] = useState<Bin3D | null>(null)
  const drag = useRef<{ x: number; a: number } | null>(null)
  const touched = useRef(false)

  // bins rise from empty once, then idle rotation until the first drag
  useEffect(() => {
    const t = setTimeout(() => setGrown(true), 150)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const spin = () => {
      if (!touched.current) setAngle((a) => a + 0.06)
      raf = requestAnimationFrame(spin)
    }
    if (!reduce) raf = requestAnimationFrame(spin)
    return () => { clearTimeout(t); cancelAnimationFrame(raf) }
  }, [])

  const down = (e: PointerEvent) => {
    touched.current = true
    drag.current = { x: e.clientX, a: angle }
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
  }
  const move = (e: PointerEvent) => {
    if (drag.current) setAngle(drag.current.a + (e.clientX - drag.current.x) * 0.45)
  }

  return (
    <div className="relative">
      <div
        className="relative h-[360px] cursor-grab touch-pan-y select-none overflow-hidden rounded-lg bg-[radial-gradient(ellipse_at_center,#16295a_0%,#0a1530_70%)] active:cursor-grabbing"
        style={{ perspective: 1000 }}
        onPointerDown={down} onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}
        role="img" aria-label={`3D view of ${items.length} dustbins and their simulated fill levels. Drag to rotate.`}
      >
        <div className="absolute left-1/2 top-[58%]" style={{ transformStyle: 'preserve-3d', transform: `rotateX(60deg) rotateZ(${angle}deg)` }}>
          {/* floor */}
          <div className="absolute" style={{
            width: cols * GAP + 40, height: rows * GAP + 40, left: -(cols * GAP + 40) / 2, top: -(rows * GAP + 40) / 2,
            background: 'repeating-linear-gradient(0deg,#93c5fd22 0 1px,transparent 1px 23px),repeating-linear-gradient(90deg,#93c5fd22 0 1px,transparent 1px 23px)',
            border: '1px solid #93c5fd55', borderRadius: 10,
          }} />
          {items.map((b, i) => {
            const c = i % COLS
            const r = Math.floor(i / COLS)
            const x = (c - (cols - 1) / 2) * GAP - W / 2
            const y = (r - (rows - 1) / 2) * GAP - W / 2
            const t = tone(b)
            const fh = grown ? (Math.min(b.fill, 100) / 100) * H : 0
            return (
              <div key={b.id} className="absolute" style={{ left: x, top: y, transformStyle: 'preserve-3d' }}
                onPointerEnter={() => setHover(b)} onPointerLeave={() => setHover(null)}>
                <Box w={W} d={W} h={fh} inset={4} faces={{ top: t.top, side: t.side, dark: t.dark }} delay={i * 70} />
                <Box w={W} d={W} h={H} glass />
              </div>
            )
          })}
        </div>

        <div className="pointer-events-none absolute left-3 top-3 rounded-md bg-night-950/70 px-3 py-2 text-xs text-brand-100 backdrop-blur">
          {hover ? (
            <>
              <div className="font-mono font-medium text-white">{hover.code}</div>
              <div className="text-brand-200/80">{hover.location}</div>
              <div className="num mt-0.5 text-sm font-semibold text-white">{hover.fill.toFixed(1)}% <span className="font-normal text-brand-200/70">of {hover.threshold}% threshold</span></div>
            </>
          ) : 'Drag to rotate. Point at a bin for details.'}
        </div>
      </div>
      {bins.length > 12 && <p className="mt-2 text-xs text-slate-500">Showing the 12 fullest of {bins.length} dustbins.</p>}
    </div>
  )
}

/** A box standing on the floor plane: floor is x/y, height goes up the z axis. */
function Box({ w, d, h, inset = 0, faces, glass = false, delay = 0 }:
  { w: number; d: number; h: number; inset?: number; faces?: { top: string; side: string; dark: string }; glass?: boolean; delay?: number }) {
  const ww = w - inset * 2
  const dd = d - inset * 2
  const ease = `${glass ? 0 : 1100}ms cubic-bezier(.2,.7,.2,1) ${delay}ms`
  const face = (extra: CSSProperties, color?: string): CSSProperties => ({
    position: 'absolute',
    backfaceVisibility: 'visible',
    transition: `height ${ease}, width ${ease}, transform ${ease}`,
    ...(glass
      ? { background: 'rgba(219,234,254,0.07)', border: '1px solid rgba(147,197,253,0.5)' }
      : { background: color }),
    ...extra,
  })
  return (
    <div className="absolute" style={{ left: inset, top: inset, transformStyle: 'preserve-3d' }}>
      {/* sides: their height is the box height, folded up from the floor */}
      <div style={face({ left: 0, top: dd, width: ww, height: h, transformOrigin: 'top', transform: 'rotateX(90deg)' }, faces?.side)} />
      <div style={face({ left: 0, top: 0, width: ww, height: h, transformOrigin: 'top', transform: 'rotateX(90deg)' }, faces?.dark)} />
      <div style={face({ left: 0, top: 0, width: h, height: dd, transformOrigin: 'left', transform: 'rotateY(-90deg)' }, faces?.dark)} />
      <div style={face({ left: ww, top: 0, width: h, height: dd, transformOrigin: 'left', transform: 'rotateY(-90deg)' }, faces?.side)} />
      <div style={face({ left: 0, top: 0, width: ww, height: dd, transform: `translateZ(${h}px)` }, faces?.top)} />
    </div>
  )
}
