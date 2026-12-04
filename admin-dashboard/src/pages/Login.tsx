import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'

import { api, errorMessage } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { Button, Field, inputCls, Modal } from '../components/ui'

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)

  if (user) return <Navigate to="/" replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(email, password)
      navigate((location.state as { from?: string })?.from ?? '/', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-700 to-slate-900 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="text-4xl">♻</div>
          <h1 className="mt-2 text-xl font-bold text-slate-900">Admin Login</h1>
          <p className="text-sm text-slate-500">AI-Based Zero Touched Waste Management</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email">
            <input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </Field>
          <Field label="Password">
            <input className={inputCls} type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</Button>
        </form>
        <button className="mt-4 w-full text-center text-sm text-emerald-700 hover:underline" onClick={() => setForgotOpen(true)}>
          Forgot password?
        </button>
      </div>
      <ForgotPassword open={forgotOpen} onClose={() => setForgotOpen(false)} />
    </div>
  )
}

function ForgotPassword({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [email, setEmail] = useState('')
  const [token, setToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [step, setStep] = useState<'email' | 'reset'>('email')

  const requestToken = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      const { data } = await api.post('/auth/forgot-password', { email })
      setMsg(data.message)
      // there is no email service; in development the backend returns the token directly
      if (data.reset_token) setToken(data.reset_token)
      setStep('reset')
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const reset = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      const { data } = await api.post('/auth/reset-password', { token, new_password: newPassword })
      setMsg(`${data.message}. You can now sign in.`)
      setStep('email')
      setToken('')
      setNewPassword('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <Modal open={open} title="Reset password" onClose={onClose}>
      {msg && <div className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{msg}</div>}
      {error && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {step === 'email' ? (
        <form onSubmit={requestToken} className="space-y-3">
          <Field label="Account email">
            <input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Button type="submit">Send reset token</Button>
        </form>
      ) : (
        <form onSubmit={reset} className="space-y-3">
          <Field label="Reset token" hint="Filled in automatically in development mode (DEV_RETURN_RESET_TOKEN=true).">
            <input className={inputCls} required value={token} onChange={(e) => setToken(e.target.value)} />
          </Field>
          <Field label="New password" hint="At least 8 characters with upper case, lower case and a digit.">
            <input className={inputCls} type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </Field>
          <Button type="submit">Reset password</Button>
        </form>
      )}
    </Modal>
  )
}
