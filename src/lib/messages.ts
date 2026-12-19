import type { Case, CaseSummary, Payment, Settings } from './types'
import { caseLabel, money } from './util'

export type WaKind = 'bill' | 'payment' | 'reminder'

export interface WaMsg {
  caseId: string
  to: string
  kind: WaKind
  text: string
  /** Values for the approved Meta template, in order: see apps-script/README */
  params: string[]
  pdfHtml?: string
  filename?: string
}

export function billMessage(s: Settings, c: Case, sum: CaseSummary): Omit<WaMsg, 'pdfHtml' | 'filename'> {
  const text = [
    `Namaste ${c.ownerName} ji,`,
    ``,
    `Your vehicle *${c.vehicleName} (${c.vehicleNo})* is repaired and ready. 🚗✅`,
    ``,
    `*${s.businessName} - Final Bill*`,
    `Case No: ${caseLabel(c.caseNo)}`,
    `Parts: ${money(sum.partsTotal)}`,
    `Labour: ${money(sum.labourTotal)}`,
    c.discount ? `Discount: -${money(c.discount)}` : '',
    `*Total Bill: ${money(sum.grandTotal)}*`,
    `Advance / Paid: ${money(sum.paid)}`,
    `*Balance Due: ${money(Math.max(0, sum.due))}*`,
    ``,
    s.billFooter,
  ]
    .filter((l) => l !== '')
    .join('\n')
  return {
    caseId: c.id,
    to: c.whatsapp,
    kind: 'bill',
    text,
    params: [c.ownerName, caseLabel(c.caseNo), `${c.vehicleName} (${c.vehicleNo})`, money(sum.grandTotal), money(sum.paid), money(Math.max(0, sum.due))],
  }
}

export function paymentMessage(s: Settings, c: Case, sum: CaseSummary, p: Payment): WaMsg {
  const text = [
    `Namaste ${c.ownerName} ji,`,
    ``,
    `We have received *${money(p.amount)}* (${p.mode}) for Case No *${caseLabel(c.caseNo)}* - ${c.vehicleName} (${c.vehicleNo}). 🙏`,
    ``,
    `Total Bill: ${money(sum.grandTotal)}${c.status === 'open' ? ' (so far, repair in progress)' : ''}`,
    `Total Paid: ${money(sum.paid)}`,
    `*Pending: ${money(Math.max(0, sum.due))}*`,
    ``,
    `- ${s.businessName}`,
  ].join('\n')
  return {
    caseId: c.id,
    to: c.whatsapp,
    kind: 'payment',
    text,
    params: [c.ownerName, money(p.amount), caseLabel(c.caseNo), money(sum.grandTotal), money(sum.paid), money(Math.max(0, sum.due))],
  }
}

export function reminderMessage(s: Settings, c: Case, sum: CaseSummary): WaMsg {
  const text = [
    `Namaste ${c.ownerName} ji,`,
    ``,
    `This is a reminder from *${s.businessName}*.`,
    `Case No: ${caseLabel(c.caseNo)} - ${c.vehicleName} (${c.vehicleNo})`,
    `Total Bill: ${money(sum.grandTotal)}`,
    `Paid: ${money(sum.paid)}`,
    `*Pending: ${money(Math.max(0, sum.due))}*`,
    ``,
    `Kindly clear the pending amount at the earliest. Thank you! 🙏`,
  ].join('\n')
  return {
    caseId: c.id,
    to: c.whatsapp,
    kind: 'reminder',
    text,
    params: [c.ownerName, caseLabel(c.caseNo), `${c.vehicleName} (${c.vehicleNo})`, money(sum.grandTotal), money(Math.max(0, sum.due))],
  }
}
