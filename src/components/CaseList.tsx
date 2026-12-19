import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownUp, Car, Search } from 'lucide-react'
import { useStore } from '../lib/store'
import { summarize } from '../lib/calc'
import type { Case, CaseSummary } from '../lib/types'
import { caseLabel, fmtDate, money } from '../lib/util'
import { Badge, Empty } from './ui'

export type Row = Case & { sum: CaseSummary }
type SortKey = 'newest' | 'oldest' | 'bill' | 'due' | 'name'

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'newest', label: 'Newest first' },
  { key: 'oldest', label: 'Oldest first' },
  { key: 'bill', label: 'Bill amount (high → low)' },
  { key: 'due', label: 'Due amount (high → low)' },
  { key: 'name', label: 'Name (A → Z)' },
]

export function StatusBadge({ c }: { c: Case }) {
  if (c.status === 'open') return <Badge tone="blue">Repair in progress</Badge>
  if (c.status === 'completed') return <Badge tone="green">Completely closed</Badge>
  return <Badge tone="orange">Pending payment</Badge>
}

export function useRows(filter: (c: Case) => boolean): Row[] {
  const { db } = useStore()
  return useMemo(() => db.cases.filter(filter).map((c) => ({ ...c, sum: summarize(db, c) })), [db, filter])
}

export default function CaseList({
  rows,
  selectable,
  selected,
  onSelect,
  toolbar,
  rowActions,
  emptyText = 'No cases here yet',
}: {
  rows: Row[]
  selectable?: boolean
  selected?: Set<string>
  onSelect?: (s: Set<string>) => void
  toolbar?: ReactNode
  rowActions?: (r: Row) => ReactNode
  emptyText?: string
}) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortKey>('newest')

  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    const f = t
      ? rows.filter((r) =>
          [r.ownerName, r.vehicleNo, r.vehicleName, r.whatsapp, caseLabel(r.caseNo), String(r.caseNo)].some((v) => String(v ?? '').toLowerCase().includes(t)),
        )
      : rows
    const s = [...f]
    s.sort((a, b) => {
      switch (sort) {
        case 'oldest':
          return a.caseNo - b.caseNo
        case 'bill':
          return b.sum.grandTotal - a.sum.grandTotal
        case 'due':
          return b.sum.due - a.sum.due
        case 'name':
          return a.ownerName.localeCompare(b.ownerName)
        default:
          return b.caseNo - a.caseNo
      }
    })
    return s
  }, [rows, q, sort])

  const allSelected = !!selected && list.length > 0 && list.every((r) => selected.has(r.id))
  const toggle = (id: string) => {
    if (!selected || !onSelect) return
    const n = new Set(selected)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    onSelect(n)
  }
  const toggleAll = () => onSelect?.(allSelected ? new Set() : new Set(list.map((r) => r.id)))

  const totals = list.reduce((t, r) => ({ bill: t.bill + r.sum.grandTotal, due: t.due + Math.max(0, r.sum.due) }), { bill: 0, due: 0 })

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, vehicle no, case no, phone…"
            className="h-11 w-full rounded-xl border border-gray-300 bg-white pl-9 pr-3 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
          />
        </label>
        <label className="relative">
          <ArrowDownUp className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="h-11 w-full appearance-none rounded-xl border border-gray-300 bg-white pl-9 pr-8 text-sm outline-none focus:border-accent sm:w-60"
            aria-label="Sort"
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {toolbar && <div className="mb-3 flex flex-wrap items-center gap-2">{toolbar}</div>}

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600">
        {selectable ? (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={allSelected} onChange={toggleAll} className="h-5 w-5 accent-[#e8571e]" />
            Select all ({list.length})
          </label>
        ) : (
          <span>{list.length} cases</span>
        )}
        <span>
          Bill {money(totals.bill)} · Due <b className="text-accent-600">{money(totals.due)}</b>
        </span>
      </div>

      {!list.length ? (
        <Empty icon={<Car className="h-10 w-10 text-gray-300" />} text={q ? 'No cases match your search' : emptyText} />
      ) : (
        <>
          {/* Cards on phone and tablet */}
          <div className="grid gap-2 sm:grid-cols-2 xl:hidden">
            {list.map((r) => (
              <div key={r.id} className={`rounded-2xl border bg-white p-3 shadow-sm ${selected?.has(r.id) ? 'border-accent ring-1 ring-accent' : 'border-gray-200'}`}>
                <div className="flex gap-3">
                  {selectable && <input type="checkbox" checked={selected?.has(r.id) ?? false} onChange={() => toggle(r.id)} className="mt-1 h-5 w-5 shrink-0 accent-[#e8571e]" />}
                  <Link to={`/case/${r.id}`} className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-accent-600">{caseLabel(r.caseNo)}</div>
                        <div className="truncate font-semibold">{r.ownerName}</div>
                        <div className="truncate text-sm text-gray-600">
                          {r.vehicleName} · <span className="font-medium">{r.vehicleNo}</span>
                        </div>
                      </div>
                      {r.photo ? <img src={r.photo} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" /> : <StatusBadge c={r} />}
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-gray-50 p-2 text-center text-xs">
                      <div>
                        <div className="text-gray-500">Bill</div>
                        <div className="font-bold">{money(r.sum.grandTotal)}</div>
                      </div>
                      <div>
                        <div className="text-gray-500">Paid</div>
                        <div className="font-bold text-green-700">{money(r.sum.paid)}</div>
                      </div>
                      <div>
                        <div className="text-gray-500">Due</div>
                        <div className="font-bold text-accent-600">{money(Math.max(0, r.sum.due))}</div>
                      </div>
                    </div>
                  </Link>
                </div>
                {rowActions && <div className="mt-2 flex flex-wrap justify-end gap-2">{rowActions(r)}</div>}
              </div>
            ))}
          </div>

          {/* Table on large screens */}
          <div className="hidden overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm xl:block">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  {selectable && (
                    <th className="w-10 px-3 py-3">
                      <input type="checkbox" checked={allSelected} onChange={toggleAll} className="h-4 w-4 accent-[#e8571e]" aria-label="Select all" />
                    </th>
                  )}
                  <th className="px-3 py-3">Case</th>
                  <th className="px-3 py-3">Owner</th>
                  <th className="px-3 py-3">Vehicle</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Bill</th>
                  <th className="px-3 py-3 text-right">Paid</th>
                  <th className="px-3 py-3 text-right">Due</th>
                  {rowActions && <th className="px-3 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {list.map((r) => (
                  <tr key={r.id} className={selected?.has(r.id) ? 'bg-accent-50' : 'hover:bg-gray-50'}>
                    {selectable && (
                      <td className="px-3 py-2">
                        <input type="checkbox" checked={selected?.has(r.id) ?? false} onChange={() => toggle(r.id)} className="h-4 w-4 accent-[#e8571e]" aria-label="Select" />
                      </td>
                    )}
                    <td className="px-3 py-2">
                      <Link to={`/case/${r.id}`} className="font-bold text-accent-600 hover:underline">
                        {caseLabel(r.caseNo)}
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium">{r.ownerName}</div>
                      <div className="text-xs text-gray-500">{r.whatsapp}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium">{r.vehicleNo}</div>
                      <div className="text-xs text-gray-500">{r.vehicleName}</div>
                    </td>
                    <td className="px-3 py-2 text-gray-600">{fmtDate(r.billedAt || r.createdAt)}</td>
                    <td className="px-3 py-2">
                      <StatusBadge c={r} />
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">{money(r.sum.grandTotal)}</td>
                    <td className="px-3 py-2 text-right text-green-700">{money(r.sum.paid)}</td>
                    <td className="px-3 py-2 text-right font-bold text-accent-600">{money(Math.max(0, r.sum.due))}</td>
                    {rowActions && (
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-1">{rowActions(r)}</div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
