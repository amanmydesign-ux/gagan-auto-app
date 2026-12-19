import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Car, CheckCheck, FileText, IndianRupee, MessageCircle, PackagePlus, Pencil, Receipt, RotateCcw, Trash2 } from 'lucide-react'
import { useStore } from '../lib/store'
import { summarize } from '../lib/calc'
import type { Case } from '../lib/types'
import { caseLabel, fmtDateTime, money, num } from '../lib/util'
import { paymentMessage } from '../lib/messages'
import { Badge, Button, Card, Empty, Field, Modal, PageHeader, PinModal, useToast } from '../components/ui'
import { StatusBadge } from '../components/CaseList'
import ItemForm, { MechanicPicker } from '../components/ItemForm'
import { PaymentModal, useCaseActions } from '../components/caseActions'
import { PhotoInput } from './NewCase'

export function ItemsTable({ c, editable }: { c: Case; editable?: boolean }) {
  const store = useStore()
  const items = store.db.items.filter((i) => i.caseId === c.id && !i.deleted).sort((a, b) => b.addedAt - a.addedAt)
  if (!items.length) return <p className="py-6 text-center text-sm text-gray-500">No items added yet.</p>
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm">
        <thead className="text-left text-xs uppercase text-gray-500">
          <tr>
            <th className="px-1 py-2">Item</th>
            <th className="px-1 py-2">Mech.</th>
            <th className="w-16 px-1 py-2 text-right">Qty</th>
            <th className="w-24 px-1 py-2 text-right">Rate</th>
            <th className="px-1 py-2 text-right">Amount</th>
            {editable && <th className="w-8" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {items.map((i) => (
            <tr key={i.id}>
              <td className="px-1 py-2">
                <div className="font-medium">{i.name}</div>
                <div className="text-[11px] text-gray-400">{fmtDateTime(i.addedAt)}</div>
              </td>
              <td className="px-1 py-2">{i.mechanicCode || '-'}</td>
              <td className="px-1 py-2 text-right">
                {editable ? (
                  <input
                    defaultValue={i.qty}
                    inputMode="decimal"
                    onBlur={(e) => num(e.target.value) !== i.qty && num(e.target.value) > 0 && store.updateItem(i.id, { qty: num(e.target.value) })}
                    className="w-14 rounded-lg border border-gray-200 px-1 py-1 text-right"
                    aria-label="Quantity"
                  />
                ) : (
                  i.qty
                )}
              </td>
              <td className="px-1 py-2 text-right">
                {editable ? (
                  <input
                    defaultValue={i.rate || ''}
                    placeholder="0"
                    inputMode="decimal"
                    onBlur={(e) => num(e.target.value) !== i.rate && store.updateItem(i.id, { rate: num(e.target.value) })}
                    className={`w-20 rounded-lg border px-1 py-1 text-right ${i.rate ? 'border-gray-200' : 'border-amber-400 bg-amber-50'}`}
                    aria-label="Rate"
                  />
                ) : (
                  money(i.rate)
                )}
              </td>
              <td className="px-1 py-2 text-right font-semibold">{money(i.qty * i.rate)}</td>
              {editable && (
                <td className="px-1 py-2 text-right">
                  <button
                    onClick={() => confirm(`Remove ${i.name}?`) && store.deleteItem(i.id)}
                    className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function CaseDetail() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const store = useStore()
  const toast = useToast()
  const navigate = useNavigate()
  const actions = useCaseActions()
  const [itemOpen, setItemOpen] = useState(false)
  const [payOpen, setPayOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [pin, setPin] = useState<null | 'complete' | 'reopen'>(null)
  const [photoBig, setPhotoBig] = useState(false)

  const c = store.db.cases.find((x) => x.id === id)
  if (!c) return <Empty icon={<Car className="h-10 w-10 text-gray-300" />} text="Case not found" action={<Link to="/all" className="text-accent-600">All cases</Link>} />

  const s = summarize(store.db, c)
  const isAdmin = store.user?.role === 'admin'
  const payments = store.db.payments.filter((p) => p.caseId === c.id).sort((a, b) => b.receivedAt - a.receivedAt)
  const userName = (uid?: string) => store.db.users.find((u) => u.id === uid)?.name ?? uid ?? '-'

  return (
    <div>
      <PageHeader
        title={`${caseLabel(c.caseNo)} · ${c.vehicleNo}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge c={c} /> Registered {fmtDateTime(c.createdAt)} by {userName(c.createdBy)}
          </span>
        }
      />

      {params.get('added') && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-green-50 p-4 text-green-800">
          <span>Case registered. Add parts as the mechanics ask for them.</span>
          <Button variant="success" size="sm" onClick={() => { setParams({}); setItemOpen(true) }}>
            <PackagePlus className="h-4 w-4" /> Add item now
          </Button>
        </div>
      )}

      <Steps c={c} />

      {/* Action bar */}
      <div className="mb-4 flex flex-wrap gap-2">
        {c.status === 'open' && (
          <>
            <Button variant="accent" onClick={() => setItemOpen(true)}>
              <PackagePlus className="h-4 w-4" /> Add item
            </Button>
            <Button onClick={() => navigate(`/case/${c.id}/bill`)}>
              <Receipt className="h-4 w-4" /> Final bill & close case
            </Button>
          </>
        )}
        {c.status !== 'completed' && (
          <Button variant="success" onClick={() => setPayOpen(true)}>
            <IndianRupee className="h-4 w-4" /> {c.status === 'open' ? 'Receive advance / part payment' : 'Receive payment'}
          </Button>
        )}
        <Button variant="outline" onClick={() => navigate(`/case/${c.id}/invoice`)}>
          <FileText className="h-4 w-4" /> {c.status === 'open' ? 'Estimate' : 'View bill'}
        </Button>
        {c.status !== 'open' && (
          <Button variant="outline" onClick={() => void actions.sendBill([c])}>
            <MessageCircle className="h-4 w-4 text-green-600" /> Send bill
          </Button>
        )}
        {c.status === 'billed' && s.due > 0 && (
          <Button variant="outline" onClick={() => void actions.sendReminders([c])}>
            <MessageCircle className="h-4 w-4 text-green-600" /> Reminder
          </Button>
        )}
        {c.status === 'billed' && isAdmin && (
          <Button variant="success" onClick={() => setPin('complete')}>
            <CheckCheck className="h-4 w-4" /> Payment complete · close
          </Button>
        )}
        {c.status !== 'open' && isAdmin && (
          <Button variant="ghost" onClick={() => setPin('reopen')}>
            <RotateCcw className="h-4 w-4" /> Reopen
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-bold">Parts / items</h2>
              <span className="font-bold">{money(s.partsTotal)}</span>
            </div>
            <ItemsTable c={c} editable={c.status === 'open'} />
          </Card>

          {c.labour.length > 0 && (
            <Card>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-bold">Labour</h2>
                <span className="font-bold">{money(s.labourTotal)}</span>
              </div>
              <div className="divide-y divide-gray-100 text-sm">
                {c.labour.map((l) => (
                  <div key={l.id} className="flex justify-between py-2">
                    <span>
                      <b>{l.mechanicCode || '-'}</b> · {l.description || 'Labour charges'}
                    </span>
                    <span className="font-semibold">{money(l.amount)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card>
            <h2 className="mb-2 font-bold">Payments</h2>
            {payments.length ? (
              <div className="divide-y divide-gray-100 text-sm">
                {payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <div>
                      <div className="font-medium">
                        {p.kind === 'advance' ? 'Advance' : 'Payment'} · {p.mode} {p.note && <span className="text-gray-500">({p.note})</span>}
                      </div>
                      <div className="text-xs text-gray-500">
                        {fmtDateTime(p.receivedAt)} · by {userName(p.receivedBy)}
                        {p.approvedBy && p.approvedBy !== p.receivedBy && ` · ${p.status} by ${userName(p.approvedBy)}`}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={`font-bold ${p.status === 'rejected' ? 'text-gray-400 line-through' : ''}`}>{money(p.amount)}</div>
                      {p.status === 'pending' && <Badge tone="amber">Waiting approval</Badge>}
                      {p.status === 'rejected' && <Badge tone="red">Rejected</Badge>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-4 text-center text-sm text-gray-500">No payment yet.</p>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <div className="space-y-1.5 text-sm">
              <Row k="Parts" v={money(s.partsTotal)} />
              <Row k="Labour" v={money(s.labourTotal)} />
              {!!c.discount && <Row k="Discount" v={'- ' + money(c.discount)} />}
              <Row k={c.status === 'open' ? 'Total so far' : 'Total bill'} v={money(s.grandTotal)} bold />
              {!!s.advance && <Row k="Advance" v={'- ' + money(s.advance)} />}
              {!!(s.paid - s.advance) && <Row k="Payments" v={'- ' + money(s.paid - s.advance)} />}
              {!!s.pendingApproval && <Row k="Waiting approval" v={money(s.pendingApproval)} muted />}
              <div className="mt-2 flex items-center justify-between rounded-xl bg-accent-50 px-3 py-2 text-accent-600">
                <span className="font-semibold">{s.due < 0 ? (c.status === 'open' ? 'Advance in hand' : 'Extra paid') : 'Balance due'}</span>
                <span className="text-xl font-bold">{money(Math.abs(s.due))}</span>
              </div>
            </div>
          </Card>
          <Card>
            <div className="mb-3 flex items-start justify-between">
              <h2 className="font-bold">Owner & vehicle</h2>
              {c.status === 'open' && (
                <button onClick={() => setEditOpen(true)} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" aria-label="Edit details">
                  <Pencil className="h-4 w-4" />
                </button>
              )}
            </div>
            {c.photo && <img src={c.photo} alt="Vehicle" onClick={() => setPhotoBig(true)} className="mb-3 aspect-[4/3] w-full cursor-zoom-in rounded-xl object-cover" />}
            <div className="space-y-1.5 text-sm">
              <Row k="Owner" v={c.ownerName} />
              <Row k="WhatsApp" v={<a href={`tel:${c.whatsapp}`} className="text-accent-600">{c.whatsapp}</a>} />
              <Row k="Vehicle" v={c.vehicleName || '-'} />
              <Row k="Vehicle no" v={c.vehicleNo} />
              {c.mechanicCode && <Row k="Mechanic" v={`${c.mechanicCode} · ${store.db.mechanics.find((m) => m.code === c.mechanicCode)?.name ?? ''}`} />}
              {c.notes && <Row k="Notes" v={c.notes} />}
              {c.billNo && <Row k="Bill no" v={`${c.billNo} · ${fmtDateTime(c.billedAt)}`} />}
              {c.completedAt && <Row k="Closed" v={`${fmtDateTime(c.completedAt)} by ${userName(c.completedBy)}`} />}
            </div>
          </Card>
        </div>
      </div>

      <Modal open={itemOpen} onClose={() => setItemOpen(false)} title={`Add item · ${c.vehicleNo}`}>
        <ItemForm c={c} />
      </Modal>
      <PaymentModal c={c} open={payOpen} onClose={() => setPayOpen(false)} />
      <EditCase c={c} open={editOpen} onClose={() => setEditOpen(false)} />
      <Modal open={photoBig} onClose={() => setPhotoBig(false)} title={c.vehicleNo} wide>
        {c.photo && <img src={c.photo} alt="Vehicle" className="w-full rounded-xl" />}
      </Modal>
      <PinModal
        open={!!pin}
        onClose={() => setPin(null)}
        title={pin === 'reopen' ? 'Reopen case' : 'Complete payment & close case'}
        subtitle={
          pin === 'reopen'
            ? 'The case goes back to open so items can be changed. The bill must be generated again.'
            : s.due > 0
              ? `${money(s.due)} is still due. Closing records the remaining ${money(s.due)} as received in cash, then closes the case completely.`
              : 'Enter your admin PIN to close this case completely.'
        }
        check={async (p) => {
          if (!(await store.verifyPin(store.user!.id, p))) return false
          if (pin === 'reopen') {
            store.reopenCase(c.id)
            toast(`${caseLabel(c.caseNo)} reopened`)
          } else {
            if (s.due > 0) {
              const pay = store.addPayment(c.id, { amount: s.due, mode: 'Cash', note: 'Balance received at closing' })
              void actions.sendMessages([paymentMessage(store.db.settings, c, { ...s, paid: s.grandTotal, due: 0 }, pay)])
            }
            store.completeCase(c.id)
            toast(`${caseLabel(c.caseNo)} completely closed`)
          }
          setPin(null)
          return true
        }}
      />
    </div>
  )

}

function Row({ k, v, bold, muted }: { k: string; v: React.ReactNode; bold?: boolean; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${bold ? 'border-t border-gray-200 pt-1.5 text-base font-bold' : ''} ${muted ? 'text-gray-400' : ''}`}>
      <span className="text-gray-500">{k}</span>
      <span className="text-right">{v}</span>
    </div>
  )
}

function EditCase({ c, open, onClose }: { c: Case; open: boolean; onClose: () => void }) {
  const store = useStore()
  const [f, setF] = useState(c)
  return (
    <Modal open={open} onClose={onClose} title="Edit details">
      <div className="space-y-3">
        <Field label="Owner name" value={f.ownerName} onChange={(e) => setF({ ...f, ownerName: e.target.value })} />
        <Field label="WhatsApp no." value={f.whatsapp} inputMode="tel" onChange={(e) => setF({ ...f, whatsapp: e.target.value })} />
        <Field label="Vehicle name" value={f.vehicleName} onChange={(e) => setF({ ...f, vehicleName: e.target.value })} />
        <Field label="Vehicle no." value={f.vehicleNo} onChange={(e) => setF({ ...f, vehicleNo: e.target.value.toUpperCase() })} />
        <Field label="Notes" value={f.notes ?? ''} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        <MechanicPicker label="Assigned mechanic" value={f.mechanicCode ?? ''} onChange={(mechanicCode) => setF({ ...f, mechanicCode })} />
        <PhotoInput value={f.photo} onChange={(photo) => setF({ ...f, photo })} />
        <Button
          className="w-full"
          onClick={() => {
            store.updateCase(c.id, { ownerName: f.ownerName, whatsapp: f.whatsapp.replace(/\D/g, ''), vehicleName: f.vehicleName, vehicleNo: f.vehicleNo, mechanicCode: f.mechanicCode ?? '', notes: f.notes, photo: f.photo ?? '' })
            onClose()
          }}
        >
          Save
        </Button>
      </div>
    </Modal>
  )
}

/** The 4 steps of a case, so everyone sees where the vehicle is. */
function Steps({ c }: { c: Case }) {
  const store = useStore()
  const hasItems = store.db.items.some((i) => i.caseId === c.id && !i.deleted)
  const at = c.status === 'completed' ? 4 : c.status === 'billed' ? 3 : hasItems ? 2 : 1
  const steps = ['Registered', 'Items added', 'Bill generated · pending payment', 'Payment complete · closed']
  return (
    <ol className="mb-4 grid grid-cols-4 gap-1 rounded-2xl bg-white p-2 shadow-sm ring-1 ring-gray-200">
      {steps.map((label, i) => {
        const n = i + 1
        const done = n < at || (n === at && c.status === 'completed')
        const now = n === at && !done
        return (
          <li key={label} className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-center text-[11px] font-medium sm:flex-row sm:text-xs ${now ? 'bg-accent-50 text-accent-600' : done ? 'text-green-700' : 'text-gray-400'}`}>
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${now ? 'bg-accent text-white' : done ? 'bg-green-600 text-white' : 'bg-gray-200 text-gray-500'}`}>{done ? '✓' : n}</span>
            <span className="leading-tight">{label}</span>
          </li>
        )
      })}
    </ol>
  )
}
