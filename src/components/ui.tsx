import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Delete, Loader2, X } from 'lucide-react'

type Variant = 'primary' | 'accent' | 'outline' | 'ghost' | 'danger' | 'success'

const variants: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-600',
  accent: 'bg-accent text-white hover:bg-accent-600',
  outline: 'border border-gray-300 bg-white text-gray-800 hover:bg-gray-50',
  ghost: 'text-gray-700 hover:bg-gray-100',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  success: 'bg-green-600 text-white hover:bg-green-700',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean }) {
  const sz = size === 'sm' ? 'h-9 px-3 text-sm' : size === 'lg' ? 'h-12 px-5 text-base' : 'h-11 px-4 text-sm'
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex select-none items-center justify-center gap-2 rounded-xl font-semibold transition active:scale-[.98] disabled:opacity-50 ${sz} ${variants[variant]} ${className}`}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  )
}

export function Field({ label, hint, className = '', ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      <input
        {...rest}
        className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
      />
      {hint && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}
    </label>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-gray-200 bg-white p-4 shadow-sm ${className}`}>{children}</div>
}

export function Badge({ children, tone = 'gray' }: { children: ReactNode; tone?: 'gray' | 'green' | 'amber' | 'red' | 'blue' | 'orange' }) {
  const t = {
    gray: 'bg-gray-100 text-gray-700',
    green: 'bg-green-100 text-green-800',
    amber: 'bg-amber-100 text-amber-800',
    red: 'bg-red-100 text-red-700',
    blue: 'bg-blue-100 text-blue-800',
    orange: 'bg-accent-100 text-accent-600',
  }[tone]
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${t}`}>{children}</span>
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-full p-2 hover:bg-gray-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** 4-digit PIN pad. Works with touch and with the keyboard. */
export function PinPad({ onComplete, error, busy }: { onComplete: (pin: string) => void; error?: string; busy?: boolean }) {
  const [pin, setPin] = useState('')
  const ref = useRef(onComplete)
  ref.current = onComplete
  const press = useCallback(
    (d: string) =>
      setPin((p) => {
        if (p.length >= 4) return p
        const n = p + d
        if (n.length === 4) setTimeout(() => ref.current(n), 60)
        return n
      }),
    [],
  )
  useEffect(() => {
    if (error) setPin('')
  }, [error])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1))
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [press])
  return (
    <div className="mx-auto w-full max-w-xs">
      <div className="mb-2 flex justify-center gap-4">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-4 w-4 rounded-full border-2 ${i < pin.length ? 'border-accent bg-accent' : 'border-gray-300'}`} />
        ))}
      </div>
      <p className="mb-3 h-5 text-center text-sm font-medium text-red-600">{busy ? <Loader2 className="mx-auto h-4 w-4 animate-spin text-gray-500" /> : error}</p>
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((d, i) =>
          d === '' ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              onClick={() => (d === 'del' ? setPin((p) => p.slice(0, -1)) : press(d))}
              className="flex h-14 items-center justify-center rounded-2xl bg-gray-100 text-xl font-semibold hover:bg-gray-200 active:bg-gray-300"
              aria-label={d === 'del' ? 'Delete' : d}
            >
              {d === 'del' ? <Delete className="h-5 w-5" /> : d}
            </button>
          ),
        )}
      </div>
    </div>
  )
}

/** Asks for a PIN and resolves when the check passes. */
export function PinModal({
  open,
  title,
  subtitle,
  onClose,
  check,
}: {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  check: (pin: string) => Promise<boolean>
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [k, setK] = useState(0)
  useEffect(() => {
    if (open) {
      setError('')
      setK((n) => n + 1)
    }
  }, [open])
  return (
    <Modal open={open} onClose={onClose} title={title}>
      {subtitle && <p className="-mt-2 mb-4 text-sm text-gray-600">{subtitle}</p>}
      <PinPad
        key={k}
        busy={busy}
        error={error}
        onComplete={async (pin) => {
          setBusy(true)
          setError('')
          const ok = await check(pin).catch(() => false)
          setBusy(false)
          if (!ok) setError('Wrong PIN, try again')
        }}
      />
    </Modal>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-brand sm:text-2xl">{title}</h1>
        {subtitle && <div className="mt-0.5 text-sm text-gray-500">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Empty({ icon, text, action }: { icon?: ReactNode; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-12 text-center text-gray-500">
      {icon}
      <p>{text}</p>
      {action}
    </div>
  )
}

// Toasts
interface Toast {
  id: number
  text: string
  tone: 'ok' | 'err'
}
const ToastCtx = createContext<(text: string, tone?: 'ok' | 'err') => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([])
  const show = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random()
    setList((l) => [...l, { id, text, tone }])
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), tone === 'err' ? 6000 : 3500)
  }, [])
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6">
        {list.map((t) => (
          <div key={t.id} className={`pointer-events-auto max-w-md rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${t.tone === 'err' ? 'bg-red-600' : 'bg-brand'}`}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
