import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'

export const TOKEN_KEY = 'wm_token'

/** The copy on GitHub Pages has a fixed address, but the API runs on the team's PC behind a tunnel link that
 *  changes; scripts/go_public.py keeps the current one in server.json on GitHub, like the driver app reads it. */
const ON_PAGES = window.location.hostname.endsWith('github.io')
const SERVER_INFO = 'https://raw.githubusercontent.com/frmirza508-collab/AI-Waste-Management-System/main/server.json'
const SERVER_INFO_API =
  'https://api.github.com/repos/frmirza508-collab/AI-Waste-Management-System/contents/server.json?ref=main'
const FOUND_KEY = 'wm_api_found'

export const api = axios.create({
  baseURL: ON_PAGES
    ? (localStorage.getItem(FOUND_KEY) ?? undefined)
    : (import.meta.env.VITE_API_URL ?? 'http://localhost:8000'),
})

/** Reads server.json; returns the API address, or null when GitHub cannot be reached. */
async function findServer(): Promise<string | null> {
  try {
    // the GitHub API has a new link at once (60 lookups an hour per network); raw.githubusercontent.com can
    // hand out the old copy for up to 5 minutes, so it is only the fallback
    const t = Date.now()
    let res = await fetch(`${SERVER_INFO_API}&t=${t}`, {
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github.raw' },
    }).catch(() => null)
    if (!res?.ok) res = await fetch(`${SERVER_INFO}?t=${t}`, { cache: 'no-store' })
    if (!res.ok) return null
    const url = ((await res.json()) as { api?: string }).api?.trim().replace(/\/+$/, '')
    if (!url) return null
    localStorage.setItem(FOUND_KEY, url)
    api.defaults.baseURL = url
    return url
  } catch {
    return null
  }
}

const serverReady: Promise<unknown> = ON_PAGES ? findServer() : Promise.resolve()

// wait for the server address (GitHub Pages only), then attach the JWT to every request
api.interceptors.request.use(async (config) => {
  if (ON_PAGES) {
    await serverReady
    config.baseURL = api.defaults.baseURL
  }
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

const loginPath = `${import.meta.env.BASE_URL}login`

api.interceptors.response.use(
  (res) => res,
  async (err: AxiosError) => {
    const config = err.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined
    // the tunnel link changed while the page was open (an old link gives no answer, or 502/503/504):
    // look it up again and repeat the request once
    const status = err.response?.status
    const tunnelGone = !err.response || status === 502 || status === 503 || status === 504
    if (ON_PAGES && tunnelGone && config && !config._retried) {
      const url = await findServer()
      if (url && url !== config.baseURL) return api.request({ ...config, baseURL: url, _retried: true } as InternalAxiosRequestConfig)
    }
    // expired / revoked token -> back to the login page
    const path = config?.url ?? ''
    if (err.response?.status === 401 && !path.includes('/auth/login')) {
      localStorage.removeItem(TOKEN_KEY)
      if (window.location.pathname !== loginPath) window.location.href = loginPath
    }
    return Promise.reject(err)
  },
)

/** Turn a FastAPI error (string detail or 422 list) into one readable message. */
export function errorMessage(err: unknown): string {
  if (err instanceof AxiosError) {
    if (!err.response) {
      return ON_PAGES
        ? 'Cannot reach the server. The PC that runs it may be off or offline.'
        : 'Cannot reach the server. Is the backend running?'
    }
    if ([502, 503, 504].includes(err.response.status)) {
      return 'The server is not answering right now. The PC that runs it may be off, or its link is changing. Try again in a minute.'
    }
    const detail = (err.response.data as { detail?: unknown })?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      return detail
        .map((d: { loc?: (string | number)[]; msg?: string }) =>
          `${(d.loc ?? []).filter((x) => x !== 'body').join('.')}: ${(d.msg ?? '').replace('Value error, ', '')}`)
        .join('; ')
    }
    return `Request failed (${err.response.status})`
  }
  return err instanceof Error ? err.message : 'Something went wrong'
}
