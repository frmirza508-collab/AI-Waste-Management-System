import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { api, TOKEN_KEY } from '../api/client'
import type { User } from '../api/types'
import { Loading } from '../components/ui'

interface AuthState {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const queryClient = useQueryClient()

  const refreshUser = async () => {
    const { data } = await api.get<User>('/auth/me')
    setUser(data)
  }

  // on page load, check that the saved token is still valid
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) {
      setLoading(false)
      return
    }
    refreshUser()
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setLoading(false))
  }, [])

  const login = async (email: string, password: string) => {
    // the dashboard always logs in through the "admin" interface
    const { data } = await api.post('/auth/login', { email, password, interface: 'admin' })
    localStorage.setItem(TOKEN_KEY, data.access_token)
    await refreshUser()
  }

  const logout = async () => {
    try {
      await api.post('/auth/logout') // revokes the token on the server
    } finally {
      localStorage.removeItem(TOKEN_KEY)
      setUser(null)
      queryClient.clear()
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

/** Route guard: only logged-in admins get through. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Loading text="Checking session..." />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}
