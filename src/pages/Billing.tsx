import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Plus, Receipt, Trash2 } from 'lucide-react'
import { useStore } from '../lib/store'
import { summarize } from '../lib/calc'
import type { LabourLine } from '../lib/types'
import { caseLabel, money, num, uid } from '../lib/util'
import { Button, Card, Empty, Field, PageHeader, PinModal, useToast } from '../components/ui'
import { useCaseActions } from '../components/caseActions'
import { ItemsTable } from './CaseDetail'

export default function Billing() {
  const { id } = useParams()
  const store = useStore()
  const toast = useToast()
  const navigate = useNavigate()
  const actions = useCaseActions()
  const c = store.db.cases.find((x) => x.id === id)
  const [labour, setLabour] = useState<LabourLine[]>(() =>
    c?.labour.length ? c.labour : [{ id: uid(), mechanicCode: c?.mechanicCode || store.db.items.find((i) => i.caseId === id && i.mechanicCode)?.mechanicCode || '', description: 'Labour charges', amount: 0 }],
  )
  const [discount, setDiscount] = useState(String(c?.discount || ''))
  const [pinOpen, setPinOpen] = useState(false)

  if (!c) return <Empty text="Case not found" />
  if (c.status !== 'open')
    return <Empty text="The final bill for this case is already generated." action={<Link className="font-semibold text-accent-600" to={`/case/${c.id}/invoice`}>View bill</Link>} />

  const draft = { ...c, labour: labour.filter((l) => num(l.amount) > 0).map((l) => ({ ...l, amount: num(l.amount) })), discount: num(discount) }
  const s = summarize(store.db, draft)
  const unpriced = store.db.items.filter((i) => i.caseId === c.id && !i.deleted && !i.rate).length
  const mechanics = store.db.mechanics.filter((m) => m.active)
  const needAdmin = store.db.settings.requireAdminPinForBill
  const upd = (i: number, patch: Partial<LabourLine>) => setLabour(labour.map((l, n) => (n === i ? { ...l, ...patch } : l)))

  return (
    <div>
      <PageHeader title={`Final bill · ${caseLabel(c.caseNo)}`} subtitle={`${c.vehicleNo} · ${c.vehicleName} · ${c.ownerName}`} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-bold">Parts (check rates)</h2>
              <span className="font-bold">{money(s.partsTotal)}</span>
            </div>
            {unpriced > 0 && <p className="mb-2 rounded-xl bg-amber-50 p-2 text-sm text-amber-800">{unpriced} item(s) have no rate yet. Fill the highlighted boxes.</p>}
            <ItemsTable c={c} editable />
          </Card>
          <Card>
            <h2 className="mb-1 font-bold">Mechanic payment (labour charges)</h2>
            <p className="mb-3 text-xs text-gray-500">Add the labour amount for each mechanic who worked on this vehicle. Only the mechanic code is printed on the bill, never the name.</p>
            <div className="space-y-3">
              {labour.map((l, i) => (
                <div key={l.id} className="grid grid-cols-[88px_1fr] gap-2 rounded-xl border border-gray-200 p-2 sm:grid-cols-[110px_1fr_130px_40px] sm:items-end sm:border-0 sm:p-0">
                  <label>
                    <span className="mb-1 block text-xs font-medium text-gray-600">Mechanic</span>
                    <select value={l.mechanicCode} onChange={(e) => upd(i, { mechanicCode: e.target.value })} className="h-11 w-full rounded-xl border border-gray-300 bg-white px-2">
                      <option value="">-</option>
                      {mechanics.map((m) => (
                        <option key={m.id} value={m.code}>
                          {m.code} ({m.name})
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field label="Work done" value={l.description} onChange={(e) => upd(i, { description: e.target.value })} />
                  <Field label="Amount (₹)" inputMode="decimal" value={l.amount || ''} onChange={(e) => upd(i, { amount: e.target.value as unknown as number })} />
                  <button onClick={() => setLabour(labour.filter((_, n) => n !== i))} className="flex h-11 items-center justify-center rounded-xl text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove line">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => setLabour([...labour, { id: uid(), mechanicCode: '', description: '', amount: 0 }])}>
              <Plus className="h-4 w-4" /> Add another mechanic
            </Button>
          </Card>
        </div>
        <div>
          <Card className="space-y-2 lg:sticky lg:top-6">
            <Line k="Parts total" v={money(s.partsTotal)} />
            <Line k="Labour total" v={money(s.labourTotal)} />
            <Field label="Discount (₹)" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
            <Line k="Grand total" v={money(s.grandTotal)} bold />
            <Line k="Advance adjusted" v={'- ' + money(s.advance)} />
            {s.paid - s.advance > 0 && <Line k="Other payments" v={'- ' + money(s.paid - s.advance)} />}
            <div className="flex items-center justify-between rounded-xl bg-accent-50 px-3 py-2 text-accent-600">
              <span className="font-semibold">Balance due</span>
              <span className="text-2xl font-bold">{money(Math.max(0, s.due))}</span>
            </div>
            <Button variant="accent" size="lg" className="w-full" onClick={() => (unpriced ? toast('Add rates for all items first', 'err') : setPinOpen(true))}>
              <Receipt className="h-5 w-5" /> Generate bill & close case
            </Button>
            <p className="text-center text-xs text-gray-500">
              Needs {needAdmin ? 'an admin' : 'your'} PIN. The bill goes to the customer on WhatsApp and the case moves to Pending payment.
            </p>
          </Card>
        </div>
      </div>
      <PinModal
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        title={needAdmin ? 'Admin PIN required' : 'Enter your PIN'}
        subtitle={`Generate the final bill of ${money(s.grandTotal)} for ${caseLabel(c.caseNo)}`}
        check={async (pin) => {
          const ok = needAdmin ? !!(await store.verifyAdminPin(pin)) : await store.verifyPin(store.user!.id, pin)
          if (!ok) return false
          const billed = store.generateBill(c.id, draft.labour, draft.discount)
          setPinOpen(false)
          toast(`Bill generated for ${caseLabel(c.caseNo)}`)
          void actions.sendBill([billed])
          navigate(`/case/${c.id}/invoice`, { replace: true })
          return true
        }}
      />
    </div>
  )
}

function Line({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between text-sm ${bold ? 'border-t border-gray-200 pt-2 text-base font-bold' : ''}`}>
      <span className="text-gray-600">{k}</span>
      <span>{v}</span>
    </div>
  )
}
