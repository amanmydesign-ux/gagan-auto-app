import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownUp, CheckCheck, Search, Wrench } from 'lucide-react'
import { useStore } from '../lib/store'
import { labourSplit } from '../lib/calc'
import type { Case, LabourLine } from '../lib/types'
import { caseLabel, fmtDate, fmtDateTime, money, num } from '../lib/util'
import { Badge, Button, Card, Empty, PageHeader, PinModal, useToast } from '../components/ui'

interface Line {
  c: Case
  l: LabourLine
  date: number
  share: number
  net: number
  type: 'percent' | 'amount'
  value: number
}

type Tab = 'unsettled' | 'daywise' | 'settled'
type Sort = 'newest' | 'oldest' | 'amount' | 'name'

const dayKey = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Labour lines of billed cases, per mechanic: Gagan Auto share, net payable and settlement. */
export default function MechanicPay() {
  const store = useStore()
  const toast = useToast()
  const mechanics = useMemo(() => [...store.db.mechanics].sort((a, b) => a.code.localeCompare(b.code)), [store.db.mechanics])

  const lines = useMemo(() => {
    const out: Line[] = []
    for (const c of store.db.cases) {
      if (c.status === 'open') continue
      for (const l of c.labour) {
        if (!(Number(l.amount) > 0) || !l.mechanicCode) continue
        const m = mechanics.find((x) => x.code === l.mechanicCode)
        const sp = labourSplit(l, m)
        out.push({ c, l, date: c.billedAt || c.createdAt, share: sp.share, net: sp.net, type: sp.type, value: sp.value })
      }
    }
    return out
  }, [store.db.cases, mechanics])

  const dueByMech = useMemo(() => {
    const map = new Map<string, { count: number; net: number }>()
    for (const x of lines) {
      if (x.l.settled) continue
      const cur = map.get(x.l.mechanicCode) ?? { count: 0, net: 0 }
      map.set(x.l.mechanicCode, { count: cur.count + 1, net: cur.net + x.net })
    }
    return map
  }, [lines])

  const [code, setCode] = useState<string>(() => [...dueByMech.keys()].sort()[0] ?? mechanics[0]?.code ?? '')
  const [tab, setTab] = useState<Tab>('unsettled')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('newest')
  const [bulkType, setBulkType] = useState<'percent' | 'amount'>('percent')
  const [bulkValue, setBulkValue] = useState('')
  const [settle, setSettle] = useState<Line[] | null>(null)

  const mech = mechanics.find((m) => m.code === code)
  const mine = lines.filter((x) => x.l.mechanicCode === code)
  const t = q.trim().toLowerCase()
  const filtered = (tab === 'settled' ? mine.filter((x) => x.l.settled) : mine.filter((x) => !x.l.settled))
    .filter((x) => !t || [x.c.ownerName, x.c.vehicleNo, caseLabel(x.c.caseNo)].some((v) => String(v).toLowerCase().includes(t)))
    .sort((a, b) =>
      sort === 'oldest' ? a.date - b.date : sort === 'amount' ? b.l.amount - a.l.amount : sort === 'name' ? a.c.ownerName.localeCompare(b.c.ownerName) : b.date - a.date,
    )
  const key = (x: Line) => x.c.id + ':' + x.l.id
  const chosen = filtered.filter((x) => selected.has(key(x)))
  const totals = (list: Line[]) => list.reduce((s, x) => ({ labour: s.labour + x.l.amount, share: s.share + x.share, net: s.net + x.net }), { labour: 0, share: 0, net: 0 })
  const tot = totals(filtered)
  const allSel = filtered.length > 0 && filtered.every((x) => selected.has(key(x)))

  const setShare = (list: Line[], type: 'percent' | 'amount', value: number) =>
    store.updateLabour(list.map((x) => ({ caseId: x.c.id, lineId: x.l.id, patch: { shareType: type, shareValue: value } })))

  return (
    <div>
      <PageHeader title="Mechanic payments" subtitle="Labour from cases whose final bill is generated. Gagan Auto share is taken out, the rest is paid to the mechanic." />

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {mechanics.map((m) => {
          const d = dueByMech.get(m.code)
          return (
            <button
              key={m.id}
              onClick={() => {
                setCode(m.code)
                setSelected(new Set())
              }}
              className={`rounded-2xl border p-3 text-left shadow-sm ${code === m.code ? 'border-accent bg-accent-50 ring-1 ring-accent' : 'border-gray-200 bg-white'} ${m.active ? '' : 'opacity-60'}`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-accent-600">{m.code}</span>
                {d ? <Badge tone="orange">{d.count}</Badge> : <Badge tone="green">Clear</Badge>}
              </div>
              <div className="truncate text-sm">{m.name}</div>
              <div className="mt-1 text-sm font-bold">{money(d?.net ?? 0)}</div>
            </button>
          )
        })}
      </div>

      {!mech ? (
        <Empty icon={<Wrench className="h-10 w-10 text-gray-300" />} text="Add mechanics in Settings first" />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-lg font-bold">
              {mech.code} · {mech.name}
            </h2>
            <div className="grid grid-cols-3 gap-1 rounded-2xl bg-gray-200 p-1">
              {(
                [
                  ['unsettled', 'Unsettled'],
                  ['daywise', 'Day-wise'],
                  ['settled', 'Settled'],
                ] as const
              ).map(([k, label]) => (
                <button key={k} onClick={() => setTab(k)} className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${tab === k ? 'bg-white shadow' : 'text-gray-600'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {tab === 'daywise' ? (
            <DayWise lines={mine} />
          ) : (
            <>
              <div className="mb-3 flex flex-col gap-2 sm:flex-row">
                <label className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, vehicle, case…" className="h-11 w-full rounded-xl border border-gray-300 bg-white pl-9 pr-3 outline-none focus:border-accent" />
                </label>
                <label className="relative">
                  <ArrowDownUp className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-11 w-full appearance-none rounded-xl border border-gray-300 bg-white pl-9 pr-8 text-sm sm:w-56" aria-label="Sort">
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="amount">Labour amount (high → low)</option>
                    <option value="name">Name (A → Z)</option>
                  </select>
                </label>
              </div>

              <div className="mb-3 grid grid-cols-3 gap-2 rounded-2xl bg-white p-3 text-center shadow-sm ring-1 ring-gray-200">
                <div>
                  <div className="text-xs text-gray-500">Labour total</div>
                  <div className="font-bold">{money(tot.labour)}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500">Gagan Auto share</div>
                  <div className="font-bold text-brand">{money(tot.share)}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500">{tab === 'settled' ? 'Paid to mechanic' : 'Net payable'}</div>
                  <div className="text-lg font-bold text-accent-600">{money(tot.net)}</div>
                </div>
              </div>

              {tab === 'unsettled' && filtered.length > 0 && (
                <Card className="mb-3">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="mr-auto text-sm text-gray-600">
                      Gagan Auto share for {chosen.length ? `${chosen.length} selected` : `all ${filtered.length}`} case(s):
                    </div>
                    <ShareType value={bulkType} onChange={setBulkType} />
                    <input
                      value={bulkValue}
                      onChange={(e) => setBulkValue(e.target.value)}
                      inputMode="decimal"
                      placeholder={bulkType === 'percent' ? '%' : '₹'}
                      className="h-10 w-24 rounded-xl border border-gray-300 px-2 text-right"
                      aria-label="Share value"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setShare(chosen.length ? chosen : filtered, bulkType, num(bulkValue))
                        toast('Share applied')
                      }}
                    >
                      Apply
                    </Button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
                    <label className="mr-2 flex items-center gap-2 text-sm">
                      <input type="checkbox" className="h-5 w-5 accent-[#e8571e]" checked={allSel} onChange={() => setSelected(allSel ? new Set() : new Set(filtered.map(key)))} />
                      Select all
                    </label>
                    <Button size="sm" variant="success" disabled={!chosen.length} onClick={() => setSettle(chosen)}>
                      <CheckCheck className="h-4 w-4" /> Settle selected ({chosen.length}) {chosen.length ? money(totals(chosen).net) : ''}
                    </Button>
                    <Button size="sm" variant="primary" onClick={() => setSettle(filtered)}>
                      <CheckCheck className="h-4 w-4" /> Settle all dues of {mech.code} · {money(tot.net)}
                    </Button>
                  </div>
                </Card>
              )}

              {!filtered.length ? (
                <Empty icon={<Wrench className="h-10 w-10 text-gray-300" />} text={tab === 'settled' ? 'Nothing settled yet' : `No unsettled case for ${mech.code}`} />
              ) : (
                <div className="space-y-2">
                  {filtered.map((x) => (
                    <div key={key(x)} className={`rounded-2xl border bg-white p-3 shadow-sm ${selected.has(key(x)) ? 'border-accent ring-1 ring-accent' : 'border-gray-200'}`}>
                      <div className="flex flex-wrap items-center gap-3">
                        {tab === 'unsettled' && (
                          <input
                            type="checkbox"
                            className="h-5 w-5 accent-[#e8571e]"
                            checked={selected.has(key(x))}
                            onChange={() => {
                              const n = new Set(selected)
                              if (n.has(key(x))) n.delete(key(x))
                              else n.add(key(x))
                              setSelected(n)
                            }}
                            aria-label="Select"
                          />
                        )}
                        <Link to={`/case/${x.c.id}`} className="min-w-[160px] flex-1">
                          <div className="text-xs font-bold text-accent-600">
                            {caseLabel(x.c.caseNo)} · {x.c.vehicleNo}
                          </div>
                          <div className="font-semibold">{x.c.ownerName}</div>
                          <div className="text-xs text-gray-500">
                            {x.l.description || 'Labour'} · bill {fmtDate(x.date)}
                            {x.l.settled && ` · settled ${fmtDateTime(x.l.settledAt)}`}
                          </div>
                        </Link>
                        <div className="text-right text-sm">
                          <div className="text-xs text-gray-500">Labour</div>
                          <div className="font-semibold">{money(x.l.amount)}</div>
                        </div>
                        <div className="flex items-center gap-1">
                          {tab === 'unsettled' ? (
                            <>
                              <ShareType value={x.type} onChange={(type) => setShare([x], type, x.value)} />
                              <input
                                key={x.type + x.value}
                                defaultValue={x.value || ''}
                                placeholder="0"
                                inputMode="decimal"
                                onBlur={(e) => num(e.target.value) !== x.value && setShare([x], x.type, num(e.target.value))}
                                className="h-10 w-20 rounded-xl border border-gray-300 px-2 text-right"
                                aria-label="Gagan Auto share"
                              />
                            </>
                          ) : (
                            <span className="text-sm text-gray-600">Share {money(x.share)}</span>
                          )}
                        </div>
                        <div className="w-24 text-right">
                          <div className="text-xs text-gray-500">Net to mechanic</div>
                          <div className="text-lg font-bold text-accent-600">{money(x.net)}</div>
                        </div>
                        {tab === 'unsettled' && (
                          <Button size="sm" variant="outline" onClick={() => setSettle([x])}>
                            Settle
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}

      <PinModal
        open={!!settle}
        onClose={() => setSettle(null)}
        title={`Settle ${mech?.code} dues`}
        subtitle={settle ? `Pay ${money(totals(settle).net)} to ${mech?.name} for ${settle.length} case(s). Enter your admin PIN.` : ''}
        check={async (pin) => {
          if (!(await store.verifyPin(store.user!.id, pin))) return false
          const now = Date.now()
          // Freeze the share as it stands, so a later change to the default does not alter paid amounts.
          store.updateLabour(
            settle!.map((x) => ({ caseId: x.c.id, lineId: x.l.id, patch: { shareType: x.type, shareValue: x.value, settled: true, settledAt: now, settledBy: store.user!.id } })),
          )
          toast(`${money(totals(settle!).net)} settled for ${mech?.code}`)
          setSelected(new Set())
          setSettle(null)
          return true
        }}
      />
    </div>
  )
}

function ShareType({ value, onChange }: { value: 'percent' | 'amount'; onChange: (v: 'percent' | 'amount') => void }) {
  return (
    <div className="flex h-10 overflow-hidden rounded-xl border border-gray-300 text-sm font-semibold">
      {(['percent', 'amount'] as const).map((t) => (
        <button key={t} type="button" onClick={() => onChange(t)} className={`w-9 ${value === t ? 'bg-brand text-white' : 'bg-white text-gray-600'}`} aria-label={t === 'percent' ? 'Percent' : 'Rupees'}>
          {t === 'percent' ? '%' : '₹'}
        </button>
      ))}
    </div>
  )
}

function DayWise({ lines }: { lines: Line[] }) {
  const days = useMemo(() => {
    const map = new Map<string, { cases: number; labour: number; share: number; net: number; unsettled: number }>()
    for (const x of lines) {
      const k = dayKey(x.date)
      const d = map.get(k) ?? { cases: 0, labour: 0, share: 0, net: 0, unsettled: 0 }
      map.set(k, { cases: d.cases + 1, labour: d.labour + x.l.amount, share: d.share + x.share, net: d.net + x.net, unsettled: d.unsettled + (x.l.settled ? 0 : x.net) })
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [lines])
  if (!days.length) return <Empty icon={<Wrench className="h-10 w-10 text-gray-300" />} text="No billed case for this mechanic yet" />
  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
      <table className="w-full min-w-[560px] text-sm">
        <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
          <tr>
            <th className="px-3 py-3">Date</th>
            <th className="px-3 py-3 text-right">Cases</th>
            <th className="px-3 py-3 text-right">Labour</th>
            <th className="px-3 py-3 text-right">Gagan share</th>
            <th className="px-3 py-3 text-right">Net</th>
            <th className="px-3 py-3 text-right">Unsettled</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {days.map(([k, d]) => (
            <tr key={k}>
              <td className="px-3 py-2 font-medium">{fmtDate(new Date(k + 'T12:00:00').getTime())}</td>
              <td className="px-3 py-2 text-right">{d.cases}</td>
              <td className="px-3 py-2 text-right">{money(d.labour)}</td>
              <td className="px-3 py-2 text-right">{money(d.share)}</td>
              <td className="px-3 py-2 text-right font-semibold">{money(d.net)}</td>
              <td className={`px-3 py-2 text-right font-bold ${d.unsettled ? 'text-accent-600' : 'text-green-700'}`}>{d.unsettled ? money(d.unsettled) : 'Settled'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

