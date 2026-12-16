import { ArrowLeft, Eye, EyeOff, KeyRound, LogIn, Trash2 } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import { api, errorMessage } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { CityScene } from '../components/CityScene'
import { ThemeToggle } from '../lib/theme'
import { Button, Field, inputCls } from '../components/ui'

// three.js is only downloaded for the login screen's 3D street
const City3D = lazy(() => import('../components/City3D'))

type Mode = 'login' | 'forgot' | 'reset'

// what each login-rule failure means for the person at the keyboard
const LOGIN_HINTS: Record<string, string> = {
  'Account suspended': 'Your account is suspended. Ask another administrator to reactivate it.',
  'Access denied': 'This account is not an administrator. Drivers sign in from the driver app.',
}

export default function Login() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const [mode, setMode] = useState<Mode>(params.get('token') ? 'reset' : 'login')
  const [notice, setNotice] = useState('')
  const [resetToken, setResetToken] = useState(params.get('token') ?? '')

  if (user) return <Navigate to="/" replace />

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.15fr)_minmax(0,540px)]">
      <aside className="relative hidden overflow-hidden bg-night-950 lg:block">
        <Suspense fallback={<CityScene className="absolute inset-x-0 bottom-0 h-[62%] w-full" />}>
          <City3D className="absolute inset-0" />
        </Suspense>
        {/* keeps the headline readable over the 3D scene */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-2/3 bg-gradient-to-b from-night-950 via-night-950/80 to-transparent" />
        <div className="relative z-10 flex flex-col gap-10 p-12">
          <Brand dark />
          <div className="max-w-lg animate-rise">
            <h2 className="font-display text-5xl font-bold leading-[1.02] tracking-tight text-white">
              Bins emptied before they overflow.
            </h2>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-brand-100/80">
              Fill levels come from each bin's sensor, or are simulated from its own accumulation rate. At the threshold the system opens a
              collection task, picks a driver and plans the route.
            </p>
          </div>
        </div>
      </aside>

      <main className="flex flex-col bg-white">
        {/* small screens get a short strip of the same street */}
        <div className="relative h-40 overflow-hidden bg-night-950 lg:hidden">
          <CityScene className="absolute inset-0 h-full w-full" />
          <div className="relative z-10 p-5"><Brand dark /></div>
        </div>
        <div className="flex justify-end px-4 pt-3"><ThemeToggle className="text-slate-600 hover:bg-slate-100" /></div>
        <div className="flex flex-1 items-center justify-center px-5 py-10">
          <div key={mode} className="w-full max-w-sm animate-rise">
            {notice && <p role="status" className="mb-5 rounded-md border border-brand-200 bg-brand-50 px-3 py-2.5 text-sm text-brand-800">{notice}</p>}
            {mode === 'login' && <LoginForm onForgot={() => { setNotice(''); setMode('forgot') }} />}
            {mode === 'forgot' && (
              <ForgotForm
                onBack={() => setMode('login')}
                onSent={(msg, token) => { setNotice(msg); setResetToken(token ?? ''); setMode('reset') }}
              />
            )}
            {mode === 'reset' && (
              <ResetForm
                initialToken={resetToken}
                onBack={() => { setNotice(''); setMode('login') }}
                onDone={() => { setNotice('Password updated. Sign in with your new password.'); setMode('login') }}
              />
            )}
          </div>
        </div>
        <p className="px-5 pb-6 text-center text-xs text-slate-500">AI-Based Zero Touched Management System for Waste Management</p>
      </main>
    </div>
  )
}

function Brand({ dark = false }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex size-9 items-center justify-center rounded-lg bg-sun-400"><Trash2 className="size-[18px] text-night-950" aria-hidden /></span>
      <span className="leading-tight">
        <span className={`block font-display text-[17px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Zero Touch</span>
        <span className={`block text-xs ${dark ? 'text-brand-200/70' : 'text-slate-500'}`}>Admin console</span>
      </span>
    </div>
  )
}

function Heading({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-7">
      <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
      <p className="mt-1.5 text-sm text-slate-600">{text}</p>
    </div>
  )
}

function FormError({ children }: { children: ReactNode }) {
  return <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">{children}</div>
}

function PasswordInput({ value, onChange, autoComplete, id }: { value: string; onChange: (v: string) => void; autoComplete: string; id?: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input id={id} className={`${inputCls} pr-10`} type={show ? 'text' : 'password'} required autoComplete={autoComplete}
        value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-1 top-1/2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-slate-500 hover:text-slate-800">
        {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </button>
    </div>
  )
}

function LoginForm({ onForgot }: { onForgot: () => void }) {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)

  // free hosting (Render) puts the API to sleep when idle; the first sign-in can take up to a minute
  useEffect(() => {
    if (!busy) return
    const t = setTimeout(() => setSlow(true), 4000)
    return () => clearTimeout(t)
  }, [busy])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(email, password) // always uses interface "admin"
      navigate((location.state as { from?: string })?.from ?? '/', { replace: true })
    } catch (err) {
      const msg = errorMessage(err)
      setError(LOGIN_HINTS[msg] ?? msg)
    } finally {
      setBusy(false)
      setSlow(false)
    }
  }

  return (
    <>
      <Heading title="Welcome back" text="Sign in with your administrator account." />
      <form onSubmit={submit} className="space-y-4" noValidate={false}>
        <Field label="Email">
          <input className={inputCls} type="email" required autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="pw" className="text-[13px] font-medium text-slate-800">Password</label>
            <button type="button" onClick={onForgot} className="cursor-pointer text-[13px] font-medium text-brand-700 hover:underline">Forgot password?</button>
          </div>
          <PasswordInput id="pw" value={password} onChange={setPassword} autoComplete="current-password" />
        </div>
        {error && <FormError>{error}</FormError>}
        <Button type="submit" className="h-11 w-full text-[15px]" loading={busy} icon={LogIn}>Sign in</Button>
        {slow && (
          <p role="status" className="text-center text-[13px] text-slate-600">
            Starting the server. On free hosting it sleeps when idle and takes up to a minute to wake up.
          </p>
        )}
      </form>
    </>
  )
}

function ForgotForm({ onBack, onSent }: { onBack: () => void; onSent: (msg: string, token?: string) => void }) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { data } = await api.post('/auth/forgot-password', { email })
      // no email service in this project: with DEV_RETURN_RESET_TOKEN=true the backend returns the token
      onSent(data.reset_token ? `${data.message}. Development mode: the reset token was filled in below.` : data.message, data.reset_token)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <BackLink onClick={onBack} />
      <Heading title="Forgot password" text="Enter your account email and we will issue a reset token." />
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email">
          <input className={inputCls} type="email" required autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        {error && <FormError>{error}</FormError>}
        <Button type="submit" className="w-full" loading={busy} icon={KeyRound}>Send reset token</Button>
      </form>
    </>
  )
}

function ResetForm({ initialToken, onBack, onDone }: { initialToken: string; onBack: () => void; onDone: () => void }) {
  const [token, setToken] = useState(initialToken)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (pw !== pw2) return setError('The two passwords do not match.')
    setError('')
    setBusy(true)
    try {
      await api.post('/auth/reset-password', { token, new_password: pw })
      onDone()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <BackLink onClick={onBack} />
      <Heading title="Set a new password" text="Tokens expire after 15 minutes and work once." />
      <form onSubmit={submit} className="space-y-4">
        <Field label="Reset token">
          <input className={`${inputCls} font-mono text-xs`} required value={token} onChange={(e) => setToken(e.target.value)} />
        </Field>
        <Field label="New password" hint="At least 8 characters, with upper case, lower case and a digit.">
          <PasswordInput value={pw} onChange={setPw} autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password">
          <PasswordInput value={pw2} onChange={setPw2} autoComplete="new-password" />
        </Field>
        {error && <FormError>{error}</FormError>}
        <Button type="submit" className="w-full" loading={busy}>Update password</Button>
      </form>
    </>
  )
}

function BackLink({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mb-6 inline-flex cursor-pointer items-center gap-1 text-[13px] font-medium text-slate-600 hover:text-slate-900">
      <ArrowLeft className="size-4" aria-hidden /> Back to sign in
    </button>
  )
}
