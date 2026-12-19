import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownUp, BadgeCheck, Check, Search, X } from 'lucide-react'
import { useStore } from '../lib/store'
import { summarize } from '../lib/calc'
import { caseLabel, fmtDateTime, money } from '../lib/util'
import { Button, Empty, PageHeader, useToast } from '../components/ui'
import { useCaseActions } from '../components/caseActions'

type Sort = 'newest' | 'amount' | 'name' | 'due'

export default function Approvals() {
  const store = useStore()
  const toast = useToast()
  const actions = useCaseActions()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('newest')

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    const list = store.db.payments
      .filter((p) => p.status === 'pending')
      .map((p) => {
        const c = store.db.cases.find((x) => x.id === p.caseId)
        return { p, c, sum: c ? summarize(store.db, c) : undefined }
      })
      .filter((r) => !t || [r.c?.ownerName, r.c?.vehicleNo, r.c && caseLabel(r.c.caseNo)].some((v) => v?.toLowerCase().includes(t)))
    list.sort((a, b) =>
      sort === 'amount'
        ? b.p.amount - a.p.amount
        : sort === 'name'
          ? (a.c?.ownerName ?? '').localeCompare(b.c?.ownerName ?? '')
          : sort === 'due'
            ? (b.sum?.due ?? 0) - (a.sum?.due ?? 0)
            : b.p.receivedAt - a.p.receivedAt,
    )
    return list
  }, [store.db, q, sort])

  const approve = (ids: string[]) => {
    if (!ids.length) return
    const done = store.approvePayments(ids)
    toast(`${done.length} payment${done.length > 1 ? 's' : ''} approved`)
    setSelected(new Set())
    void actions.notifyApproved(done)
  }
  const total = rows.filter((r) => selected.has(r.p.id)).reduce((t, r) => t + r.p.amount, 0)
  const allSel = rows.length > 0 && rows.every((r) => selected.has(r.p.id))

  return (
    <div>
      <PageHeader title="Payment approvals" subtitle="Payments entered by the manager, waiting for an admin" />
      {!rows.length && !q ? (
        <Empty icon={<BadgeCheck className="h-10 w-10 text-gray-300" />} text="Nothing waiting for approval" />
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
                <option value="amount">Amount (high → low)</option>
                <option value="due">Due amount (high → low)</option>
                <option value="name">Name (A → Z)</option>
              </select>
            </label>
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <label className="mr-2 flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-[#e8571e]" checked={allSel} onChange={() => setSelected(allSel ? new Set() : new Set(rows.map((r) => r.p.id)))} />
              Select all
            </label>
            <Button variant="success" size="sm" disabled={!selected.size} onClick={() => approve([...selected])}>
              <Check className="h-4 w-4" /> Approve selected ({selected.size}) {total ? money(total) : ''}
            </Button>
            <Button variant="outline" size="sm" onClick={() => confirm(`Approve all ${rows.length} payments?`) && approve(rows.map((r) => r.p.id))}>
              <BadgeCheck className="h-4 w-4 text-green-600" /> Approve all ({rows.length})
            </Button>
          </div>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {rows.map(({ p, c, sum }) => (
              <div key={p.id} className={`rounded-2xl border bg-white p-3 shadow-sm ${selected.has(p.id) ? 'border-accent ring-1 ring-accent' : 'border-gray-200'}`}>
                <div className="flex gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 h-5 w-5 shrink-0 accent-[#e8571e]"
                    checked={selected.has(p.id)}
                    onChange={() => {
                      const n = new Set(selected)
                      if (n.has(p.id)) n.delete(p.id)
                      else n.add(p.id)
                      setSelected(n)
                    }}
                    aria-label="Select"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {c && (
                          <Link to={`/case/${c.id}`} className="text-xs font-bold text-accent-600 hover:underline">
                            {caseLabel(c.caseNo)} · {c.vehicleNo}
                          </Link>
                        )}
                        <div className="truncate font-semibold">{c?.ownerName ?? 'Unknown case'}</div>
                      </div>
                      <div className="text-xl font-bold">{money(p.amount)}</div>
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      {p.mode}
                      {p.note && ` · ${p.note}`} · {fmtDateTime(p.receivedAt)} · by {store.db.users.find((u) => u.id === p.receivedBy)?.name}
                    </div>
                    {sum && (
                      <div className="mt-1 text-xs text-gray-600">
                        Bill {money(sum.grandTotal)} · Paid {money(sum.paid)} · Due after approval <b>{money(Math.max(0, sum.due - p.amount))}</b>
                      </div>
                    )}
                    <div className="mt-2 flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => confirm('Reject this payment entry?') && store.rejectPayment(p.id)}>
                        <X className="h-4 w-4" /> Reject
                      </Button>
                      <Button size="sm" variant="success" onClick={() => approve([p.id])}>
                        <Check className="h-4 w-4" /> Approve
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
