import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

const current = (): Theme => (document.documentElement.classList.contains('dark') ? 'dark' : 'light')

/** Light / night mode. Saved in localStorage; the first visit follows the operating system. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(current)
  useEffect(() => {
    const onChange = () => setTheme(current())
    window.addEventListener('themechange', onChange)
    return () => window.removeEventListener('themechange', onChange)
  }, [])
  const toggle = () => {
    const next: Theme = current() === 'dark' ? 'light' : 'dark'
    document.documentElement.classList.toggle('dark', next === 'dark')
    localStorage.setItem('theme', next)
    window.dispatchEvent(new Event('themechange'))
  }
  return { theme, toggle }
}

/** Sun / moon switch. The icon turns as it changes, so the click visibly does something. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggle } = useTheme()
  const dark = theme === 'dark'
  return (
    <button type="button" onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to night mode'} title={dark ? 'Light mode' : 'Night mode'}
      className={`relative inline-flex size-9 cursor-pointer items-center justify-center overflow-hidden rounded-md transition-colors ${className}`}>
      <Sun className={`absolute size-[18px] transition-all duration-500 ${dark ? 'rotate-90 scale-0 opacity-0' : 'rotate-0 scale-100 opacity-100'}`} aria-hidden />
      <Moon className={`absolute size-[18px] transition-all duration-500 ${dark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-0 opacity-0'}`} aria-hidden />
    </button>
  )
}
