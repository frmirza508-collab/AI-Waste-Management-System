import type { Suggestion } from '../api/types'
import { Badge, Button, statusTone } from './ui'

/** Ranked ML driver suggestions with an "Assign" button per driver. */
export function SuggestionList({ items, onPick, busy, pickLabel = 'Assign' }:
  { items: Suggestion[]; onPick: (driverId: number) => void; busy?: boolean; pickLabel?: string }) {
  if (!items.length) return <div className="py-4 text-sm text-slate-400">No eligible drivers (all unavailable).</div>
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((s, i) => (
        <li key={s.driver_id} className="flex flex-wrap items-center gap-3 py-3">
          <div className="w-6 text-center text-sm font-bold text-slate-400">#{i + 1}</div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-800">{s.name}</span>
              <span className="text-xs text-slate-400">{s.code}{s.vehicle ? ` · ${s.vehicle}` : ''}</span>
              <Badge tone={statusTone[s.availability]}>{s.availability}</Badge>
              {s.recommended && <Badge tone="green">recommended</Badge>}
            </div>
            <div className="mt-1 text-xs text-slate-500">{s.reasons.join(' · ')}</div>
          </div>
          <div className="w-32">
            <div className="flex justify-between text-xs text-slate-500"><span>score</span><span className="font-semibold text-slate-700">{s.score.toFixed(0)}</span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200">
              <div className={`h-full ${s.recommended ? 'bg-emerald-500' : 'bg-amber-400'}`} style={{ width: `${s.score}%` }} />
            </div>
          </div>
          <Button size="sm" onClick={() => onPick(s.driver_id)} disabled={busy}>{pickLabel}</Button>
        </li>
      ))}
    </ul>
  )
}

export function SyntheticNote({ text }: { text: string }) {
  return <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">⚠ {text}</div>
}
