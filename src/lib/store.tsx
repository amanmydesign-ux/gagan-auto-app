import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { get, set } from 'idb-keyval'
import type { Case, DB, Item, LabourLine, Mechanic, Op, PayMode, Payment, Settings, Table, User } from './types'
import { pinHash, uid } from './util'
import { summarize } from './calc'
import { callBackend, pull, push, type Auth, type ServerMeta } from './api'

const DB_KEY = 'ga.db.v1'
const QUEUE_KEY = 'ga.queue.v1'
const URL_KEY = 'ga.backendUrl'
const SESSION_KEY = 'ga.session'
const LOGIN_AT_KEY = 'ga.loginAt'
export const EXPIRED_KEY = 'ga.expired'
/** Everyone has to log in again after this long. */
const SESSION_MS = 2 * 60 * 60 * 1000
export const DEFAULT_PIN = '1234'

const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  businessName: 'Gagan Auto Centre',
  tagline: 'Vehicle Repairing & Auto Parts',
  address: '',
  phone: '',
  gstin: '',
  billFooter: 'Thank you for choosing Gagan Auto Centre. Drive safe!',
  backupPath: 'Gagan Auto/Backups',
  requireAdminPinForBill: true,
  updatedAt: 0,
}

async function defaultDb(): Promise<DB> {
  const mk = async (id: string, name: string, role: User['role']): Promise<User> => ({
    id,
    name,
    role,
    pinHash: await pinHash(id, DEFAULT_PIN),
    mustChangePin: true,
    updatedAt: 0,
  })
  return {
    users: [await mk('malkit', 'Malkit', 'admin'), await mk('ekmeet', 'Ekmeet', 'admin'), await mk('manager', 'Manager', 'manager')],
    mechanics: Array.from({ length: 10 }, (_, i) => ({
      id: 'mech' + (i + 1),
      code: 'M' + String(i + 1).padStart(2, '0'),
      name: 'Mechanic ' + (i + 1),
      active: true,
      updatedAt: 0,
    })),
    cases: [],
    items: [],
    payments: [],
    settings: DEFAULT_SETTINGS,
  }
}

function applyOps(db: DB, ops: Op[]): DB {
  const next: DB = { ...db, users: [...db.users], mechanics: [...db.mechanics], cases: [...db.cases], items: [...db.items], payments: [...db.payments] }
  for (const op of ops) {
    if (op.table === 'settings') {
      next.settings = { ...next.settings, ...(op.record as unknown as Settings) }
      continue
    }
    const list = next[op.table] as unknown as { id: string }[]
    const i = list.findIndex((r) => r.id === op.record.id)
    if (i >= 0) list[i] = { ...list[i], ...op.record }
    else list.push(op.record)
  }
  return next
}

function normalize(db: Partial<DB>, fallback: DB): DB {
  return {
    users: db.users?.length ? db.users : fallback.users,
    mechanics: db.mechanics?.length ? db.mechanics : fallback.mechanics,
    cases: (db.cases ?? []).map((c) => ({ ...c, labour: Array.isArray(c.labour) ? c.labour : [], discount: Number(c.discount) || 0 })),
    items: db.items ?? [],
    payments: db.payments ?? [],
    settings: { ...DEFAULT_SETTINGS, ...(db.settings ?? {}) },
  }
}

export interface SyncState {
  syncing: boolean
  pending: number
  lastSync?: number
  error?: string
}

interface NewCaseInput {
  ownerName: string
  whatsapp: string
  vehicleName: string
  vehicleNo: string
  mechanicCode?: string
  photo?: string
  notes?: string
}

interface StoreCtx {
  ready: boolean
  db: DB
  user: User | null
  backendUrl: string
  meta: ServerMeta
  sync: SyncState
  login(userId: string, pin: string): Promise<string | null>
  logout(): void
  setBackendUrl(url: string): Promise<void>
  syncNow(): Promise<void>
  backend<T = unknown>(action: string, payload?: Record<string, unknown>): Promise<T>
  verifyPin(userId: string, pin: string): Promise<boolean>
  verifyAdminPin(pin: string): Promise<User | null>
  createCase(input: NewCaseInput, advance?: { amount: number; mode: PayMode; note?: string }): Case
  updateCase(id: string, patch: Partial<Case>): void
  addItem(caseId: string, item: { name: string; qty: number; rate: number; mechanicCode?: string }): void
  updateItem(id: string, patch: Partial<Item>): void
  deleteItem(id: string): void
  addPayment(caseId: string, p: { amount: number; mode: PayMode; note?: string }): Payment
  approvePayments(ids: string[]): Payment[]
  rejectPayment(id: string): void
  generateBill(caseId: string, labour: LabourLine[], discount: number): Case
  completeCase(caseId: string): void
  /** Change labour lines (share, settled) on billed cases: [caseId, lineId, patch] */
  updateLabour(changes: { caseId: string; lineId: string; patch: Partial<LabourLine> }[]): void
  reopenCase(caseId: string): void
  saveSettings(patch: Partial<Settings>): void
  saveMechanic(m: Mechanic): void
  setPin(userId: string, pin: string): Promise<void>
  importDb(db: DB): void
}

const Ctx = createContext<StoreCtx | null>(null)

export function useStore() {
  const c = useContext(Ctx)
  if (!c) throw new Error('StoreProvider missing')
  return c
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [db, setDb] = useState<DB | null>(null)
  const [session, setSession] = useState<Auth | null>(() => {
    try {
      const at = Number(localStorage.getItem(LOGIN_AT_KEY) || 0)
      if (Date.now() - at > SESSION_MS) {
        if (localStorage.getItem(SESSION_KEY)) localStorage.setItem(EXPIRED_KEY, '1')
        localStorage.removeItem(SESSION_KEY)
        return null
      }
      return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
    } catch {
      return null
    }
  })
  const [backendUrl, setUrl] = useState(() => localStorage.getItem(URL_KEY) || '')
  const [meta, setMeta] = useState<ServerMeta>({})
  const [sync, setSync] = useState<SyncState>({ syncing: false, pending: 0 })

  const dbRef = useRef<DB | null>(null)
  const queueRef = useRef<Op[]>([])
  const sessionRef = useRef(session)
  const urlRef = useRef(backendUrl)
  const flushing = useRef(false)
  sessionRef.current = session
  urlRef.current = backendUrl

  // Load from this device first, so the app opens instantly and works offline.
  useEffect(() => {
    ;(async () => {
      const fallback = await defaultDb()
      const stored = (await get(DB_KEY)) as DB | undefined
      const queue = ((await get(QUEUE_KEY)) as Op[] | undefined) ?? []
      const data = stored ? normalize(stored, fallback) : fallback
      dbRef.current = data
      queueRef.current = queue
      setDb(data)
      setSync((s) => ({ ...s, pending: queue.length }))
      setReady(true)
    })()
  }, [])

  const persist = useCallback((next: DB) => {
    dbRef.current = next
    setDb(next)
    void set(DB_KEY, next)
  }, [])

  const receive = useCallback(
    async (data: DB, m: ServerMeta) => {
      const fallback = await defaultDb()
      // Re-apply changes made on this device that the server has not stored yet.
      const merged = applyOps(normalize(data, fallback), queueRef.current)
      persist(merged)
      setMeta(m)
    },
    [persist],
  )

  const flush = useCallback(async () => {
    const url = urlRef.current
    const auth = sessionRef.current
    if (!url || !auth || flushing.current) return
    flushing.current = true
    setSync((s) => ({ ...s, syncing: true }))
    try {
      const ops = [...queueRef.current]
      const res = ops.length ? await push(url, auth, ops) : await pull(url, auth)
      queueRef.current = queueRef.current.slice(ops.length)
      await set(QUEUE_KEY, queueRef.current)
      await receive(res.data, res.meta)
      setSync({ syncing: false, pending: queueRef.current.length, lastSync: Date.now() })
      if (queueRef.current.length) setTimeout(() => void flush(), 200)
    } catch (e) {
      setSync((s) => ({ ...s, syncing: false, pending: queueRef.current.length, error: (e as Error).message }))
    } finally {
      flushing.current = false
    }
  }, [receive])

  const commit = useCallback(
    (ops: Op[]) => {
      const cur = dbRef.current!
      let next = applyOps(cur, ops)
      // Keep each touched case's totals current, so the sheet shows them.
      const touched = new Set<string>()
      for (const op of ops) {
        if (op.table === 'cases') touched.add(op.record.id)
        if (op.table === 'items' || op.table === 'payments') touched.add(String(op.record.caseId))
      }
      const extra: Op[] = []
      for (const id of touched) {
        const c = next.cases.find((x) => x.id === id)
        if (!c) continue
        const s = summarize(next, c)
        const rec: Op['record'] = { id, updatedAt: Date.now(), partsTotal: s.partsTotal, labourTotal: s.labourTotal, grandTotal: s.grandTotal, paid: s.paid, due: s.due }
        // A billed case that is fully paid closes by itself and leaves Pending payment.
        if (c.status === 'billed' && s.due <= 0 && !s.pendingApproval) {
          Object.assign(rec, { status: 'completed', completedAt: Date.now(), completedBy: sessionRef.current?.userId ?? 'system' })
        }
        extra.push({ table: 'cases', record: rec })
      }
      next = applyOps(next, extra)
      const all = [...ops, ...extra].map((op) =>
        op.table === 'cases' ? { ...op, record: { ...next.cases.find((c) => c.id === op.record.id)! } as unknown as Op['record'] } : op,
      )
      persist(next)
      if (urlRef.current) {
        queueRef.current = [...queueRef.current, ...all]
        void set(QUEUE_KEY, queueRef.current)
        setSync((s) => ({ ...s, pending: queueRef.current.length }))
        void flush()
      }
    },
    [persist, flush],
  )

  // Pull fresh data regularly and whenever the app comes back to the screen.
  useEffect(() => {
    if (!ready || !backendUrl || !session) return
    void flush()
    const t = setInterval(() => void flush(), 45000)
    const onFocus = () => document.visibilityState === 'visible' && void flush()
    document.addEventListener('visibilitychange', onFocus)
    window.addEventListener('online', onFocus)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onFocus)
      window.removeEventListener('online', onFocus)
    }
  }, [ready, backendUrl, session, flush])

  useEffect(() => {
    if (!session) return
    const check = () => {
      const at = Number(localStorage.getItem(LOGIN_AT_KEY) || 0)
      if (Date.now() - at > SESSION_MS) {
        localStorage.setItem(EXPIRED_KEY, '1')
        localStorage.removeItem(SESSION_KEY)
        setSession(null)
      }
    }
    check()
    const t = setInterval(check, 30000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', check)
    }
  }, [session])

  const user = useMemo(() => (db && session ? db.users.find((u) => u.id === session.userId) ?? null : null), [db, session])

  const me = () => sessionRef.current?.userId ?? 'unknown'
  const isAdmin = () => dbRef.current?.users.find((u) => u.id === me())?.role === 'admin'
  const op = (table: Table, record: Record<string, unknown> & { id: string }): Op => ({ table, record: { ...record, updatedAt: Date.now() } })

  const value: StoreCtx | null = db && {
    ready,
    db,
    user,
    backendUrl,
    meta,
    sync,

    async login(userId, pin) {
      const hash = await pinHash(userId, pin)
      const auth = { userId, pinHash: hash }
      if (urlRef.current) {
        try {
          const res = await pull(urlRef.current, auth)
          sessionRef.current = auth
          await receive(res.data, res.meta)
        } catch (e) {
          const msg = (e as Error).message
          if (/pin|auth/i.test(msg)) return 'Wrong PIN'
          // Offline: fall back to the PIN saved on this device.
          const u = dbRef.current!.users.find((x) => x.id === userId)
          if (!u || u.pinHash !== hash) return 'Could not reach the server: ' + msg
        }
      } else {
        const u = dbRef.current!.users.find((x) => x.id === userId)
        if (!u || u.pinHash !== hash) return 'Wrong PIN'
      }
      localStorage.setItem(SESSION_KEY, JSON.stringify(auth))
      localStorage.setItem(LOGIN_AT_KEY, String(Date.now()))
      localStorage.removeItem(EXPIRED_KEY)
      setSession(auth)
      return null
    },

    logout() {
      localStorage.removeItem(SESSION_KEY)
      setSession(null)
    },

    async setBackendUrl(url) {
      const clean = url.trim()
      if (clean) {
        const auth = sessionRef.current
        if (!auth) throw new Error('Log in first')
        const res = await pull(clean, auth)
        // Data on this device that the server does not have yet is uploaded once.
        const cur = dbRef.current!
        const known = new Set([...res.data.cases, ...res.data.items, ...res.data.payments].map((r) => r.id))
        const missing: Op[] = [
          ...cur.cases.filter((r) => !known.has(r.id)).map((r) => ({ table: 'cases' as const, record: r as unknown as Op['record'] })),
          ...cur.items.filter((r) => !known.has(r.id)).map((r) => ({ table: 'items' as const, record: r as unknown as Op['record'] })),
          ...cur.payments.filter((r) => !known.has(r.id)).map((r) => ({ table: 'payments' as const, record: r as unknown as Op['record'] })),
        ]
        queueRef.current = [...queueRef.current, ...missing]
        await set(QUEUE_KEY, queueRef.current)
        await receive(res.data, res.meta)
      }
      localStorage.setItem(URL_KEY, clean)
      urlRef.current = clean
      setUrl(clean)
      if (clean) void flush()
    },

    syncNow: flush,

    async backend<T>(action: string, payload: Record<string, unknown> = {}) {
      if (!urlRef.current) throw new Error('Google Sheets backend is not connected. Add it in Settings.')
      return callBackend<T>(urlRef.current, action, sessionRef.current, payload)
    },

    async verifyPin(userId, pin) {
      const u = dbRef.current!.users.find((x) => x.id === userId)
      return !!u && u.pinHash === (await pinHash(userId, pin))
    },

    async verifyAdminPin(pin) {
      for (const u of dbRef.current!.users.filter((x) => x.role === 'admin')) {
        if (u.pinHash === (await pinHash(u.id, pin))) return u
      }
      return null
    },

    createCase(input, advance) {
      const cur = dbRef.current!
      const now = Date.now()
      const c: Case = {
        id: uid(),
        caseNo: cur.cases.reduce((m, x) => Math.max(m, x.caseNo), 0) + 1,
        createdAt: now,
        createdBy: me(),
        ...input,
        vehicleNo: input.vehicleNo.toUpperCase(),
        status: 'open',
        labour: [],
        discount: 0,
        updatedAt: now,
      }
      const ops: Op[] = [op('cases', c as unknown as Op['record'])]
      if (advance && advance.amount > 0) {
        const p: Payment = {
          id: uid(),
          caseId: c.id,
          amount: advance.amount,
          mode: advance.mode,
          kind: 'advance',
          note: advance.note,
          receivedBy: me(),
          receivedAt: now,
          status: 'approved',
          approvedBy: me(),
          approvedAt: now,
          updatedAt: now,
        }
        ops.push(op('payments', p as unknown as Op['record']))
      }
      commit(ops)
      return c
    },

    updateCase(id, patch) {
      commit([op('cases', { ...patch, id })])
    },

    addItem(caseId, item) {
      const now = Date.now()
      const rec: Item = { id: uid(), caseId, ...item, addedBy: me(), addedAt: now, updatedAt: now }
      commit([op('items', rec as unknown as Op['record'])])
    },

    updateItem(id, patch) {
      const it = dbRef.current!.items.find((i) => i.id === id)
      if (it) commit([op('items', { ...patch, id, caseId: it.caseId })])
    },

    deleteItem(id) {
      const it = dbRef.current!.items.find((i) => i.id === id)
      if (it) commit([op('items', { id, caseId: it.caseId, deleted: true })])
    },

    addPayment(caseId, p) {
      const now = Date.now()
      const admin = isAdmin()
      const rec: Payment = {
        id: uid(),
        caseId,
        amount: p.amount,
        mode: p.mode,
        note: p.note,
        kind: 'payment',
        receivedBy: me(),
        receivedAt: now,
        status: admin ? 'approved' : 'pending',
        approvedBy: admin ? me() : undefined,
        approvedAt: admin ? now : undefined,
        updatedAt: now,
      }
      commit([op('payments', rec as unknown as Op['record'])])
      return rec
    },

    approvePayments(ids) {
      const now = Date.now()
      const list = dbRef.current!.payments.filter((p) => ids.includes(p.id) && p.status === 'pending')
      commit(list.map((p) => op('payments', { id: p.id, caseId: p.caseId, status: 'approved', approvedBy: me(), approvedAt: now })))
      return list.map((p) => ({ ...p, status: 'approved' as const }))
    },

    rejectPayment(id) {
      const p = dbRef.current!.payments.find((x) => x.id === id)
      if (p) commit([op('payments', { id, caseId: p.caseId, status: 'rejected', approvedBy: me(), approvedAt: Date.now() })])
    },

    generateBill(caseId, labour, discount) {
      const c = dbRef.current!.cases.find((x) => x.id === caseId)!
      const now = Date.now()
      commit([op('cases', { id: caseId, labour, discount, status: 'billed', billNo: c.billNo || 'B-' + String(c.caseNo).padStart(4, '0'), billedAt: now, billedBy: me() })])
      return dbRef.current!.cases.find((x) => x.id === caseId)!
    },

    updateLabour(changes) {
      const cur = dbRef.current!
      const byCase = new Map<string, typeof changes>()
      for (const ch of changes) byCase.set(ch.caseId, [...(byCase.get(ch.caseId) ?? []), ch])
      const ops: Op[] = []
      for (const [caseId, list] of byCase) {
        const c = cur.cases.find((x) => x.id === caseId)
        if (!c) continue
        const labour = c.labour.map((l) => {
          const ch = list.filter((x) => x.lineId === l.id)
          return ch.reduce((acc, x) => ({ ...acc, ...x.patch }), l)
        })
        ops.push(op('cases', { id: caseId, labour }))
      }
      if (ops.length) commit(ops)
    },

    completeCase(caseId) {
      commit([op('cases', { id: caseId, status: 'completed', completedAt: Date.now(), completedBy: me() })])
    },

    reopenCase(caseId) {
      commit([op('cases', { id: caseId, status: 'open', completedAt: undefined, completedBy: undefined })])
    },

    saveSettings(patch) {
      commit([op('settings', { ...dbRef.current!.settings, ...patch, id: 'settings' } as unknown as Record<string, unknown> & { id: string })])
    },

    saveMechanic(m) {
      commit([op('mechanics', m as unknown as Op['record'])])
    },

    async setPin(userId, pin) {
      const hash = await pinHash(userId, pin)
      // PINs are changed directly on the server, never through the sync queue.
      if (urlRef.current) await callBackend(urlRef.current, 'setPin', sessionRef.current, { userId, newHash: hash })
      const cur = dbRef.current!
      persist({ ...cur, users: cur.users.map((u) => (u.id === userId ? { ...u, pinHash: hash, mustChangePin: false, updatedAt: Date.now() } : u)) })
      if (userId === sessionRef.current?.userId) {
        const auth = { userId, pinHash: hash }
        sessionRef.current = auth
        localStorage.setItem(SESSION_KEY, JSON.stringify(auth))
        setSession(auth)
      }
    },

    importDb(data) {
      void (async () => {
        const next = normalize(data, await defaultDb())
        persist(next)
        if (urlRef.current) {
          const ops: Op[] = [
            ...next.cases.map((r) => ({ table: 'cases' as const, record: r as unknown as Op['record'] })),
            ...next.items.map((r) => ({ table: 'items' as const, record: r as unknown as Op['record'] })),
            ...next.payments.map((r) => ({ table: 'payments' as const, record: r as unknown as Op['record'] })),
            ...next.mechanics.map((r) => ({ table: 'mechanics' as const, record: r as unknown as Op['record'] })),
          ]
          queueRef.current = [...queueRef.current, ...ops]
          await set(QUEUE_KEY, queueRef.current)
          void flush()
        }
      })()
    },
  }

  if (!value) return <Splash />
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

function Splash() {
  return (
    <div className="flex h-dvh items-center justify-center bg-brand-50">
      <img src={import.meta.env.BASE_URL + 'logo.png'} alt="Gagan Auto Centre" className="h-28 w-28 animate-pulse rounded-2xl" />
    </div>
  )
}
