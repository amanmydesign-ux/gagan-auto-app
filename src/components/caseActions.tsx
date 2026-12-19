import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { summarize } from '../lib/calc'
import { billHtml, logoDataUrl } from '../lib/bill'
import { billMessage, paymentMessage, reminderMessage } from '../lib/messages'
import type { Case, PayMode, Payment } from '../lib/types'
import { caseLabel, money, num } from '../lib/util'
import { useWhatsApp } from './wa'
import { Button, Field, Modal, useToast } from './ui'

export function useCaseActions() {
  const store = useStore()
  const send = useWhatsApp()

  return {
    sendMessages: send,
    /** Final bill on WhatsApp, with the PDF attached when automatic sending is set up. */
    async sendBill(cases: Case[]) {
      const db = store.db
      const logo = store.meta.waConfigured ? await logoDataUrl(db) : ''
      await send(
        cases.map((c) => ({
          ...billMessage(db.settings, c, summarize(db, c)),
          pdfHtml: store.meta.waConfigured ? billHtml(db, c, logo) : undefined,
          filename: `${caseLabel(c.caseNo)}-bill.pdf`,
        })),
      )
    },
    async sendReminders(cases: Case[]) {
      const db = store.db
      await send(cases.map((c) => reminderMessage(db.settings, c, summarize(db, c))))
    },
    /** Payment receipt messages for payments that were pending and are now approved. */
    async notifyApproved(payments: Payment[]) {
      const db = store.db
      const msgs = payments
        .map((p) => {
          const c = db.cases.find((x) => x.id === p.caseId)
          if (!c) return null
          const s = summarize(db, c)
          const extra = payments.filter((x) => x.caseId === c.id).reduce((t, x) => t + x.amount, 0)
          return paymentMessage(db.settings, c, { ...s, paid: s.paid + extra, due: s.due - extra }, p)
        })
        .filter((m): m is NonNullable<typeof m> => !!m)
      await send(msgs)
    },
  }
}

export function PaymentModal({ c, open, onClose, onDone }: { c: Case; open: boolean; onClose: () => void; onDone?: (p: Payment) => void }) {
  const store = useStore()
  const toast = useToast()
  const send = useWhatsApp()
  const sum = summarize(store.db, c)
  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState<PayMode>('Cash')
  const [note, setNote] = useState('')
  const isAdmin = store.user?.role === 'admin'

  useEffect(() => {
    if (open) {
      setAmount('')
      setNote('')
      setMode('Cash')
    }
  }, [open])

  const save = () => {
    const amt = num(amount)
    if (amt <= 0) return toast('Enter the amount received', 'err')
    const p = store.addPayment(c.id, { amount: amt, mode, note: note.trim() || undefined })
    if (p.status === 'approved') {
      toast(`${money(amt)} received for ${caseLabel(c.caseNo)}`)
      // Build the receipt from the totals including this payment.
      const after = { ...sum, paid: sum.paid + amt, due: sum.due - amt }
      void send([paymentMessage(store.db.settings, c, after, p)])
    } else {
      toast(`${money(amt)} entry sent to admin for approval`)
    }
    onDone?.(p)
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title={`Receive payment · ${caseLabel(c.caseNo)}`}>
      <div className="mb-4 grid grid-cols-3 gap-2 rounded-xl bg-gray-50 p-3 text-center text-sm">
        <div>
          <div className="text-gray-500">Bill</div>
          <div className="font-bold">{money(sum.grandTotal)}</div>
        </div>
        <div>
          <div className="text-gray-500">Paid</div>
          <div className="font-bold text-green-700">{money(sum.paid)}</div>
        </div>
        <div>
          <div className="text-gray-500">Due</div>
          <div className="font-bold text-accent-600">{money(Math.max(0, sum.due))}</div>
        </div>
      </div>
      <div className="space-y-3">
        <div className="flex gap-2">
          <Field label="Amount received (₹)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus className="flex-1" />
          {sum.due > 0 && (
            <Button variant="outline" className="mt-6" onClick={() => setAmount(String(sum.due))}>
              Full due
            </Button>
          )}
        </div>
        <ModePicker value={mode} onChange={setMode} />
        <Field label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="UPI ref no., cheque no., etc." />
        {!isAdmin && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">This entry will go to an admin for approval before it counts as received.</p>}
        <Button variant="accent" size="lg" className="w-full" onClick={save}>
          {isAdmin ? 'Save payment' : 'Send for approval'}
        </Button>
      </div>
    </Modal>
  )
}

export function ModePicker({ value, onChange }: { value: PayMode; onChange: (m: PayMode) => void }) {
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-gray-700">Mode</span>
      <div className="grid grid-cols-3 gap-2">
        {(['Cash', 'UPI', 'Other'] as PayMode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onChange(m)}
            className={`h-11 rounded-xl border text-sm font-semibold ${value === m ? 'border-accent bg-accent-50 text-accent-600' : 'border-gray-300 bg-white'}`}
          >
            {m}
          </button>
        ))}
      </div>
    </div>
  )
}
