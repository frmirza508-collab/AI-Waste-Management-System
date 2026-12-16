/*
  Shared UI primitives. Built in the shadcn style (Tailwind + lucide), sized for a dense ops console:
  8 / 12 / 16 / 24 px spacing, 13-14 px table text, 36 px controls, 6 px radius, 1 px borders, no gradients.
*/
import { AlertCircle, Inbox, Loader2, RotateCw, Search, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'

import { errorMessage } from '../api/client'

export const inputCls =
  'h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 ' +
  'transition-colors hover:border-slate-400 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15 ' +
  'disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500'

// ---------- buttons ----------
type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
const variants: Record<Variant, string> = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 active:bg-brand-900',
  secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 hover:border-slate-400',
  danger: 'bg-red-700 text-white hover:bg-red-800',
  ghost: 'text-slate-700 hover:bg-slate-100',
}

export function Button({ variant = 'primary', size = 'md', className = '', loading = false, icon: Icon, children, disabled, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; loading?: boolean; icon?: LucideIcon }) {
  const sz = size === 'sm' ? 'h-8 px-2.5 text-[13px]' : 'h-9 px-3.5 text-sm'
  return (
    <button
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-[color,background-color,border-color,transform] duration-150 active:scale-[.97] disabled:active:scale-100 disabled:cursor-not-allowed disabled:opacity-50 ${sz} ${variants[variant]} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : Icon && <Icon className="size-4" aria-hidden />}
      {children}
    </button>
  )
}

/** Square icon-only button. `label` is required so screen readers can announce it. */
export function IconButton({ icon: Icon, label, className = '', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex size-9 cursor-pointer items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 ${className}`}
      {...props}
    >
      <Icon className="size-[18px]" aria-hidden />
    </button>
  )
}

// ---------- layout ----------
export function Card({ title, actions, children, className = '', flush = false }:
  { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`rounded-lg border border-line bg-white ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          {typeof title === 'string' ? <h2 className="text-sm font-semibold text-slate-900">{title}</h2> : title}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={flush ? '' : 'p-4'}>{children}</div>
    </section>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

/** Filter row that sits above a table. */
export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">{children}</div>
}

export function SearchInput({ label, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <input type="search" aria-label={label} placeholder={label} className={`${inputCls} pl-8`} {...props} />
    </div>
  )
}

// ---------- status ----------
const tones = {
  green: 'bg-brand-50 text-brand-800 ring-brand-700/20',
  yellow: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  red: 'bg-red-50 text-red-800 ring-red-600/20',
  blue: 'bg-sky-50 text-sky-800 ring-sky-600/20',
  gray: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  purple: 'bg-cyan-50 text-cyan-800 ring-cyan-600/20', // kept for older pages; no purple in this palette
}
const dots: Record<keyof typeof tones, string> = {
  green: 'bg-brand-600', yellow: 'bg-amber-500', red: 'bg-red-600', blue: 'bg-sky-600', gray: 'bg-slate-400', purple: 'bg-cyan-600',
}
export type Tone = keyof typeof tones

export function Badge({ tone = 'gray', children, dot = true }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[tone]}`}>
      {dot && <span className={`size-1.5 rounded-full ${dots[tone]}`} aria-hidden />}
      {children}
    </span>
  )
}

// colour used for each status value across the app (colour is never the only signal: the text is always shown)
export const statusTone: Record<string, Tone> = {
  active: 'green', suspended: 'red', inactive: 'gray',
  available: 'green', busy: 'yellow', unavailable: 'gray',
  pending: 'yellow', assigned: 'blue', in_progress: 'blue', completed: 'green', cancelled: 'gray',
  low: 'gray', medium: 'yellow', high: 'red',
  reported: 'red', resolved: 'green',
  info: 'blue', warning: 'yellow', critical: 'red',
  maintenance: 'yellow', out_of_service: 'red',
}

/** Small label that marks a value as simulated (there are no physical sensors). */
export function SimulatedTag({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center rounded border border-dashed border-slate-300 px-1.5 py-px text-[11px] font-medium uppercase tracking-wide text-slate-500 ${className}`}
      title="Fill levels come from the simulator, using each dustbin's accumulation rate. There are no physical sensors.">
      Simulated
    </span>
  )
}

// ---------- states ----------
export function Spinner({ className = '' }: { className?: string }) {
  return <Loader2 className={`size-5 animate-spin text-brand-700 ${className}`} aria-hidden />
}

/** Skeleton rows in the shape of the content, so the layout does not jump when data arrives. */
export function Loading({ text = 'Loading', rows = 4 }: { text?: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="space-y-2.5 p-4">
      <span className="sr-only">{text}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <div className="h-3.5 w-20 animate-pulse rounded bg-slate-200" />
          <div className="h-3.5 flex-1 animate-pulse rounded bg-slate-100" style={{ maxWidth: `${60 - i * 8}%` }} />
          <div className="h-3.5 w-16 animate-pulse rounded bg-slate-100" />
        </div>
      ))}
    </div>
  )
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (!error) return null
  return (
    <div role="alert" className="my-3 flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="flex-1">{errorMessage(error)}</span>
      {onRetry && (
        <button onClick={onRetry} className="inline-flex cursor-pointer items-center gap-1 font-medium underline-offset-2 hover:underline">
          <RotateCw className="size-3.5" aria-hidden /> Retry
        </button>
      )}
    </div>
  )
}

/** Empty state with an icon, one sentence and (usually) the action that fills it. */
export function EmptyState({ icon: Icon = Inbox, title, text, action }:
  { icon?: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 flex size-10 items-center justify-center rounded-full border border-line bg-slate-50">
        <Icon className="size-5 text-slate-500" aria-hidden />
      </div>
      <p className="text-sm font-medium text-slate-900">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-600">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** Short form kept for older pages. */
export function Empty({ text }: { text: string }) {
  return <EmptyState title={text} />
}

// ---------- forms ----------
export function Field({ label, children, hint, error }: { label: string; children: ReactNode; hint?: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-slate-800">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-red-700">{error}</span>
        : hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

export function Modal({ open, title, onClose, children, wide = false, description }:
  { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean; description?: string }) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    // move focus into the dialog (first field, else the panel)
    const first = panel.current?.querySelector<HTMLElement>('input:not([disabled]), select, textarea, button[type="submit"]')
    ;(first ?? panel.current)?.focus()
    return () => { document.removeEventListener('keydown', onKey); prev?.focus() }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:pt-16" onMouseDown={onClose}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        tabIndex={-1}
        className={`w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} rounded-lg border border-line bg-white shadow-lg outline-none`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-3.5">
          <div>
            <h3 id={`${id}-t`} className="text-[15px] font-semibold text-slate-900">{title}</h3>
            {description && <p className="mt-0.5 text-sm text-slate-600">{description}</p>}
          </div>
          <IconButton icon={X} label="Close dialog" onClick={onClose} className="-mr-2 -mt-1" />
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

/** Footer row for forms inside a Modal. */
export function FormActions({ children }: { children: ReactNode }) {
  return <div className="col-span-full mt-2 flex justify-end gap-2 border-t border-line pt-4">{children}</div>
}

// ---------- data ----------
export function FillBar({ value, threshold = 80, wide = false }: { value: number; threshold?: number; wide?: boolean }) {
  const full = value >= threshold
  const color = full ? 'bg-red-600' : value >= threshold * 0.75 ? 'bg-amber-500' : 'bg-brand-600'
  return (
    <div className="flex items-center gap-2.5">
      <div
        role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} aria-label="Fill level"
        className={`relative h-2 ${wide ? 'w-full' : 'w-28'} overflow-hidden rounded-full bg-slate-200`}
      >
        <div className={`h-full rounded-full ${color} transition-[width] duration-500`} style={{ width: `${Math.min(value, 100)}%` }} />
        {/* threshold marker */}
        <div className="absolute inset-y-0 w-px bg-slate-500/60" style={{ left: `${threshold}%` }} aria-hidden />
      </div>
      <span className={`num w-10 font-mono text-xs ${full ? 'font-medium text-red-700' : 'text-slate-700'}`}>{value.toFixed(0)}%</span>
    </div>
  )
}

export function StatCard({ label, value, hint, tone = 'gray', icon: Icon }:
  { label: string; value: ReactNode; hint?: string; tone?: Tone; icon?: LucideIcon }) {
  const ink: Record<Tone, string> = {
    green: 'text-brand-700', yellow: 'text-amber-700', red: 'text-red-700', blue: 'text-sky-700', gray: 'text-slate-500', purple: 'text-cyan-700',
  }
  const tilt = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    e.currentTarget.style.transform = `perspective(700px) rotateX(${(-y * 8).toFixed(2)}deg) rotateY(${(x * 10).toFixed(2)}deg) translateZ(0)`
  }
  return (
    <div onPointerMove={tilt} onPointerLeave={(e) => (e.currentTarget.style.transform = '')}
      className="rounded-xl border border-line bg-white px-4 py-3.5 shadow-[0_1px_0_#1d4ed80d] transition-[transform,box-shadow] duration-200 ease-out will-change-transform hover:shadow-[0_12px_28px_-12px_#1d4ed855]">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-slate-600">{label}</span>
        {Icon && <Icon className={`size-4 ${ink[tone]}`} aria-hidden />}
      </div>
      <div className="num mt-1.5 text-2xl font-semibold text-slate-900">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-slate-500">{hint}</div>}
    </div>
  )
}

/** Table wrapper that scrolls sideways on small screens. */
export function Table({ head, children, caption }: { head: ReactNode[]; children: ReactNode; caption?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-[13px]">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="bg-slate-50">
          <tr className="border-b border-line">
            {head.map((h, i) => <th key={i} scope="col" className="whitespace-nowrap px-4 py-2.5 text-xs font-medium text-slate-600">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  )
}

export const td = 'whitespace-nowrap px-4 py-3 align-middle text-slate-800'
export const tr = 'transition-colors hover:bg-slate-50/80'

/** Monospace identifier (bin code, driver code, plate). */
export function Code({ children }: { children: ReactNode }) {
  return <span className="font-mono text-[12.5px] font-medium text-slate-900">{children}</span>
}

/** Tabs in the style of a segmented control. */
export function Segmented<T extends string>({ value, onChange, options, label }:
  { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: LucideIcon }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
      {options.map((o) => (
        <button
          key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded px-2.5 text-[13px] font-medium transition-colors ${value === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
        >
          {o.icon && <o.icon className="size-3.5" aria-hidden />}{o.label}
        </button>
      ))}
    </div>
  )
}
