import { useCallback, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Download, FileText, IndianRupee, MessageCircle, PackagePlus, PlusCircle } from 'lucide-react'
import { useStore } from '../lib/store'
import type { Case } from '../lib/types'
import { caseLabel, downloadText, fmtDate } from '../lib/util'
import CaseList, { useRows, type Row } from '../components/CaseList'
import { Button, PageHeader } from '../components/ui'
import { PaymentModal, useCaseActions } from '../components/caseActions'

const iconBtn = 'inline-flex h-9 items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-semibold hover:bg-gray-50'

export function OpenCases() {
  const rows = useRows(useCallback((c: Case) => c.status === 'open', []))
  const navigate = useNavigate()
  return (
    <div>
      <PageHeader
        title="Open cases"
        subtitle="Vehicles under repair"
        actions={
          <Button variant="accent" onClick={() => navigate('/new')}>
            <PlusCircle className="h-4 w-4" /> New case
          </Button>
        }
      />
      <CaseList
        rows={rows}
        emptyText="No vehicle under repair"
        rowActions={(r) => (
          <>
            <Link to={`/add-item/${r.id}`} className={iconBtn}>
              <PackagePlus className="h-4 w-4 text-accent" /> Item
            </Link>
            <Link to={`/case/${r.id}/bill`} className={iconBtn}>
              <FileText className="h-4 w-4" /> Bill
            </Link>
          </>
        )}
      />
    </div>
  )
}

export function PendingPayment() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'unpaid' ? 'unpaid' : 'partial'
  const partial = useRows(useCallback((c: Case) => c.status === 'billed', []))
  const rowsPartial = partial.filter((r) => r.sum.paid > 0)
  const rowsUnpaid = partial.filter((r) => r.sum.paid <= 0)
  const rows = tab === 'partial' ? rowsPartial : rowsUnpaid
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [pay, setPay] = useState<Row | null>(null)
  const [busy, setBusy] = useState(false)
  const actions = useCaseActions()
  const navigate = useNavigate()
  const chosen = rows.filter((r) => selected.has(r.id))

  const bulk = async (kind: 'bill' | 'reminder', list: Row[]) => {
    if (!list.length) return
    if (list.length > 1 && !confirm(`Send WhatsApp ${kind === 'bill' ? 'bill' : 'payment reminder'} to ${list.length} customers?`)) return
    setBusy(true)
    await (kind === 'bill' ? actions.sendBill(list) : actions.sendReminders(list))
    setBusy(false)
  }

  return (
    <div>
      <PageHeader title="Pending for payment" subtitle="Bill generated, payment not complete. Fully paid cases leave this list and stay in All cases." />
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-gray-200 p-1 sm:inline-grid">
        {(
          [
            ['partial', `Partial / advance paid (${rowsPartial.length})`],
            ['unpaid', `No payment received (${rowsUnpaid.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => {
              setParams({ tab: k })
              setSelected(new Set())
            }}
            className={`rounded-xl px-3 py-2 text-sm font-semibold ${tab === k ? 'bg-white shadow' : 'text-gray-600'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <CaseList
        rows={rows}
        selectable
        selected={selected}
        onSelect={setSelected}
        emptyText={tab === 'partial' ? 'No case with partial payment' : 'No case without payment'}
        toolbar={
          <>
            <Button variant="success" size="sm" loading={busy} disabled={!chosen.length} onClick={() => void bulk('reminder', chosen)}>
              <MessageCircle className="h-4 w-4" /> Reminder to selected ({chosen.length})
            </Button>
            <Button variant="outline" size="sm" disabled={busy || !rows.length} onClick={() => void bulk('reminder', rows)}>
              <MessageCircle className="h-4 w-4 text-green-600" /> Reminder to all ({rows.length})
            </Button>
            <Button variant="outline" size="sm" disabled={busy || !chosen.length} onClick={() => void bulk('bill', chosen)}>
              <FileText className="h-4 w-4" /> Send bill to selected
            </Button>
          </>
        }
        rowActions={(r) => (
          <>
            <button className={iconBtn} onClick={() => navigate(`/case/${r.id}/invoice`)}>
              <FileText className="h-4 w-4" /> Bill
            </button>
            <button className={iconBtn} onClick={() => void actions.sendBill([r])}>
              <MessageCircle className="h-4 w-4 text-green-600" /> Send
            </button>
            <button className={iconBtn} onClick={() => setPay(r)}>
              <IndianRupee className="h-4 w-4 text-accent" /> Pay
            </button>
          </>
        )}
      />
      {pay && <PaymentModal c={pay} open onClose={() => setPay(null)} />}
    </div>
  )
}

export function Completed() {
  const rows = useRows(useCallback((c: Case) => c.status === 'completed', []))
  return (
    <div>
      <PageHeader title="Completely closed" subtitle="Repaired, billed and fully paid" />
      <CaseList
        rows={rows}
        emptyText="No completely closed case yet"
        rowActions={(r) => (
          <Link to={`/case/${r.id}/invoice`} className={iconBtn}>
            <FileText className="h-4 w-4" /> Bill
          </Link>
        )}
      />
    </div>
  )
}

export function AllCases() {
  const { db } = useStore()
  const [status, setStatus] = useState<'all' | Case['status']>('all')
  const rows = useRows(useCallback((c: Case) => status === 'all' || c.status === status, [status]))
  const exportCsv = () => {
    const head = ['Case No', 'Date', 'Owner', 'WhatsApp', 'Vehicle', 'Vehicle No', 'Status', 'Parts', 'Labour', 'Discount', 'Total', 'Paid', 'Due', 'Bill No', 'Bill Date', 'Closed On']
    const lines = rows.map((r) =>
      [caseLabel(r.caseNo), fmtDate(r.createdAt), r.ownerName, r.whatsapp, r.vehicleName, r.vehicleNo, r.status, r.sum.partsTotal, r.sum.labourTotal, r.discount, r.sum.grandTotal, r.sum.paid, r.sum.due, r.billNo ?? '', fmtDate(r.billedAt), fmtDate(r.completedAt)]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(','),
    )
    downloadText(`gagan-auto-cases-${new Date().toISOString().slice(0, 10)}.csv`, [head.join(','), ...lines].join('\n'), 'text/csv')
  }
  const counts = {
    all: db.cases.length,
    open: db.cases.filter((c) => c.status === 'open').length,
    billed: db.cases.filter((c) => c.status === 'billed').length,
    completed: db.cases.filter((c) => c.status === 'completed').length,
  }
  return (
    <div>
      <PageHeader
        title="All cases"
        subtitle={`Total ${counts.all} cases`}
        actions={
          <Button variant="outline" onClick={exportCsv}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap gap-2">
        {(
          [
            ['all', 'All'],
            ['open', 'In repair'],
            ['billed', 'Pending payment'],
            ['completed', 'Completely closed'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setStatus(k)}
            className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${status === k ? 'border-brand bg-brand text-white' : 'border-gray-300 bg-white'}`}
          >
            {label} ({counts[k]})
          </button>
        ))}
      </div>
      <CaseList rows={rows} />
    </div>
  )
}

/** Receive any payment (advance, part or full) against an open or billed case. */
export function ReceivePayment() {
  const rows = useRows(useCallback((c: Case) => c.status !== 'completed', []))
  const [pay, setPay] = useState<Row | null>(null)
  return (
    <div>
      <PageHeader title="Receive payment" subtitle="Advance, part payment or full payment against a case. Tap Receive on the vehicle." />
      <CaseList
        rows={rows}
        emptyText="No open or pending case"
        rowActions={(r) => (
          <Button size="sm" variant="success" onClick={() => setPay(r)}>
            <IndianRupee className="h-4 w-4" /> Receive
          </Button>
        )}
      />
      {pay && <PaymentModal c={pay} open onClose={() => setPay(null)} />}
    </div>
  )
}

/** Open cases (still in repair) where an advance or part payment has come in. */
export function AdvanceReceived() {
  const all = useRows(useCallback((c: Case) => c.status === 'open', []))
  const rows = all.filter((r) => r.sum.paid > 0)
  const [pay, setPay] = useState<Row | null>(null)
  return (
    <div>
      <PageHeader title="Advance / partial received" subtitle="Vehicles still in repair where the customer has already paid something" />
      <CaseList
        rows={rows}
        emptyText="No open case with advance or part payment"
        rowActions={(r) => (
          <>
            <Link to={`/add-item/${r.id}`} className={iconBtn}>
              <PackagePlus className="h-4 w-4 text-accent" /> Item
            </Link>
            <button className={iconBtn} onClick={() => setPay(r)}>
              <IndianRupee className="h-4 w-4 text-green-600" /> Receive
            </button>
          </>
        )}
      />
      {pay && <PaymentModal c={pay} open onClose={() => setPay(null)} />}
    </div>
  )
}
