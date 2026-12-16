import { useMutation } from '@tanstack/react-query'
import { Check, KeyRound, Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { Badge, Button, Card, ErrorBox, Field, inputCls, PageHeader, statusTone } from '../components/ui'
import { fmtDateTime, label } from '../lib/format'

function Saved({ show, text }: { show: boolean; text: string }) {
  if (!show) return null
  return <span role="status" className="inline-flex items-center gap-1 text-sm text-brand-700"><Check className="size-4" aria-hidden />{text}</span>
}

export default function Profile() {
  const { user, refreshUser } = useAuth()
  const [f, setF] = useState({ name: user?.name ?? '', email: user?.email ?? '', phone: user?.phone ?? '' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = useMutation({
    mutationFn: () => api.patch('/users/me', { name: f.name, email: f.email, phone: f.phone || null }),
    onSuccess: () => refreshUser(),
  })

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [pwError, setPwError] = useState('')
  const change = useMutation({
    mutationFn: () => api.post('/auth/change-password', { current_password: pw.current, new_password: pw.next }),
    onSuccess: () => setPw({ current: '', next: '', confirm: '' }),
  })
  const submitPw = (e: FormEvent) => {
    e.preventDefault()
    setPwError('')
    if (pw.next !== pw.confirm) return setPwError('The new passwords do not match.')
    change.mutate()
  }

  if (!user) return null
  return (
    <>
      <PageHeader title="Profile" subtitle="Your administrator account." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card title="Account details">
          <dl className="mb-5 grid grid-cols-3 gap-3 rounded-md border border-line bg-slate-50 p-3 text-[13px]">
            <div><dt className="text-slate-500">Role</dt><dd className="mt-0.5 font-medium text-slate-900">{label(user.role)}</dd></div>
            <div><dt className="text-slate-500">Status</dt><dd className="mt-1"><Badge tone={statusTone[user.status]}>{label(user.status)}</Badge></dd></div>
            <div><dt className="text-slate-500">Created</dt><dd className="mt-0.5 text-slate-900">{fmtDateTime(user.created_at)}</dd></div>
          </dl>
          <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-4">
            <Field label="Full name"><input className={inputCls} required minLength={2} value={f.name} onChange={set('name')} /></Field>
            <Field label="Email" hint="Used to sign in."><input className={inputCls} type="email" required value={f.email} onChange={set('email')} /></Field>
            <Field label="Phone"><input className={inputCls} type="tel" value={f.phone} onChange={set('phone')} /></Field>
            <ErrorBox error={save.error} />
            <div className="flex items-center gap-3">
              <Button type="submit" icon={Save} loading={save.isPending}>Save details</Button>
              <Saved show={save.isSuccess} text="Saved" />
            </div>
          </form>
        </Card>

        <Card title="Change password">
          <form onSubmit={submitPw} className="space-y-4">
            <Field label="Current password">
              <input className={inputCls} type="password" required autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
            </Field>
            <Field label="New password" hint="At least 8 characters with upper case, lower case and a digit.">
              <input className={inputCls} type="password" required autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            </Field>
            <Field label="Confirm new password" error={pwError || undefined}>
              <input className={inputCls} type="password" required autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
            </Field>
            <ErrorBox error={change.error} />
            <div className="flex items-center gap-3">
              <Button type="submit" icon={KeyRound} loading={change.isPending}>Change password</Button>
              <Saved show={change.isSuccess} text="Password changed" />
            </div>
          </form>
        </Card>
      </div>
    </>
  )
}
