import type { Case, CaseSummary, DB, LabourLine, Mechanic } from './types'

export function summarize(db: DB, c: Case): CaseSummary {
  const items = db.items.filter((i) => i.caseId === c.id && !i.deleted)
  const partsTotal = items.reduce((s, i) => s + i.qty * i.rate, 0)
  const labourTotal = (c.labour || []).reduce((s, l) => s + (Number(l.amount) || 0), 0)
  const grandTotal = Math.max(0, partsTotal + labourTotal - (Number(c.discount) || 0))
  const pays = db.payments.filter((p) => p.caseId === c.id)
  const paid = pays.filter((p) => p.status === 'approved').reduce((s, p) => s + p.amount, 0)
  const advance = pays.filter((p) => p.status === 'approved' && p.kind === 'advance').reduce((s, p) => s + p.amount, 0)
  const pendingApproval = pays.filter((p) => p.status === 'pending').reduce((s, p) => s + p.amount, 0)
  return { partsTotal, labourTotal, grandTotal, paid, advance, pendingApproval, due: grandTotal - paid }
}

/** Gagan Auto's share and the mechanic's net for one labour line. */
export function labourSplit(l: LabourLine, mech?: Mechanic) {
  const type = l.shareType ?? 'percent'
  const value = l.shareValue ?? (type === 'percent' ? mech?.sharePercent ?? 0 : 0)
  const amount = Number(l.amount) || 0
  const share = Math.min(amount, Math.max(0, type === 'percent' ? (amount * value) / 100 : value))
  return { type, value, share, net: amount - share }
}
