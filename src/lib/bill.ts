import type { Case, DB } from './types'
import { summarize } from './calc'
import { caseLabel, fmtDate, fmtDateTime, money } from './util'

let logoCache: string | null = null

/** The logo as a data URL, so the bill PDF made by Google has it too. */
export async function logoDataUrl(db: DB): Promise<string> {
  if (db.settings.logo?.startsWith('data:')) return db.settings.logo
  if (db.settings.logo) return db.settings.logo
  if (logoCache) return logoCache
  try {
    const blob = await (await fetch(import.meta.env.BASE_URL + 'logo.png')).blob()
    logoCache = await new Promise<string>((res) => {
      const r = new FileReader()
      r.onload = () => res(String(r.result))
      r.readAsDataURL(blob)
    })
  } catch {
    logoCache = ''
  }
  return logoCache
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)

/** A self-contained bill page. Mechanic names never appear on it, only their codes. */
export function billHtml(db: DB, c: Case, logo: string): string {
  const s = db.settings
  const sum = summarize(db, c)
  const items = db.items.filter((i) => i.caseId === c.id && !i.deleted).sort((a, b) => a.addedAt - b.addedAt)
  const pays = db.payments.filter((p) => p.caseId === c.id && p.status === 'approved').sort((a, b) => a.receivedAt - b.receivedAt)
  const isFinal = c.status !== 'open'
  const row = (cells: string[], cls = '') => `<tr class="${cls}">${cells.map((x) => `<td>${x}</td>`).join('')}</tr>`
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(caseLabel(c.caseNo))} - ${esc(c.ownerName)}</title>
<style>
*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#1f232b;margin:0;padding:18px;font-size:13px;background:#fff}
.wrap{max-width:760px;margin:0 auto}
.head{display:flex;align-items:center;gap:14px;border-bottom:3px solid #e8571e;padding-bottom:10px}
.head img{width:84px;height:84px;object-fit:contain;border-radius:10px}
.head h1{margin:0;font-size:22px;letter-spacing:.5px}.head p{margin:2px 0;color:#555}
.title{display:flex;justify-content:space-between;align-items:flex-end;margin:14px 0 8px}
.title h2{margin:0;font-size:17px;color:#e8571e;text-transform:uppercase;letter-spacing:1px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px;background:#f6f6f7;border-radius:8px;padding:10px 12px}
.grid b{display:inline-block;min-width:96px;color:#555;font-weight:600}
table{width:100%;border-collapse:collapse;margin-top:12px}
th{background:#1f232b;color:#fff;text-align:left;padding:7px 8px;font-size:12px}
td{padding:6px 8px;border-bottom:1px solid #e5e5e5}
td:nth-last-child(-n+1),th:nth-last-child(-n+1){text-align:right}
.tot{margin-left:auto;width:300px;margin-top:10px}.tot td{border:none;padding:4px 8px}
.tot .g td{font-size:15px;font-weight:700;border-top:2px solid #1f232b}
.tot .due td{font-size:16px;font-weight:700;color:#e8571e}
.sec{font-weight:700;margin-top:14px;font-size:13px}
.foot{margin-top:22px;border-top:1px dashed #bbb;padding-top:8px;color:#555;text-align:center}
.stamp{display:inline-block;padding:3px 10px;border-radius:20px;font-size:11px;font-weight:700;background:${isFinal ? '#dcfce7;color:#166534' : '#fef3c7;color:#92400e'}}
@media (max-width:560px){.grid{grid-template-columns:1fr}.head img{width:64px;height:64px}.head h1{font-size:18px}}
@media print{body{padding:0}}
</style></head><body><div class="wrap">
<div class="head">${logo ? `<img src="${esc(logo)}" alt="">` : ''}<div><h1>${esc(s.businessName)}</h1><p>${esc(s.tagline)}</p>
${s.address ? `<p>${esc(s.address)}</p>` : ''}${s.phone || s.gstin ? `<p>${s.phone ? 'Ph: ' + esc(s.phone) : ''}${s.gstin ? ' &nbsp; GSTIN: ' + esc(s.gstin) : ''}</p>` : ''}</div></div>
<div class="title"><h2>${isFinal ? 'Final Bill' : 'Estimate (repair in progress)'}</h2><span class="stamp">${c.status === 'completed' ? 'PAID' : isFinal ? 'BILLED' : 'OPEN'}</span></div>
<div class="grid">
<div><b>Case No</b> ${esc(caseLabel(c.caseNo))}</div><div><b>Bill No</b> ${esc(c.billNo || '-')}</div>
<div><b>Owner</b> ${esc(c.ownerName)}</div><div><b>Bill Date</b> ${esc(fmtDate(c.billedAt || Date.now()))}</div>
<div><b>WhatsApp</b> ${esc(c.whatsapp)}</div><div><b>Received On</b> ${esc(fmtDate(c.createdAt))}</div>
<div><b>Vehicle</b> ${esc(c.vehicleName)}</div><div><b>Vehicle No</b> ${esc(c.vehicleNo)}</div>
</div>
<table><thead><tr><th>#</th><th>Spare part / item</th><th>Mech.</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead><tbody>
${items.length ? items.map((i, n) => row([String(n + 1), esc(i.name), esc(i.mechanicCode || '-'), String(i.qty), money(i.rate), money(i.qty * i.rate)])).join('') : row(['', 'No parts', '', '', '', money(0)])}
</tbody></table>
${c.labour.length ? `<table><thead><tr><th>#</th><th>Labour / service</th><th>Mechanic code</th><th>Amount</th></tr></thead><tbody>
${c.labour.map((l, n) => row([String(n + 1), esc(l.description || 'Labour charges'), esc(l.mechanicCode || '-'), money(l.amount)])).join('')}</tbody></table>` : ''}
<table class="tot"><tbody>
${row(['Parts total', money(sum.partsTotal)])}
${row(['Labour total', money(sum.labourTotal)])}
${c.discount ? row(['Discount', '- ' + money(c.discount)]) : ''}
${row(['Grand total', money(sum.grandTotal)], 'g')}
${sum.advance ? row(['Less: advance', '- ' + money(sum.advance)]) : ''}
${sum.paid - sum.advance ? row(['Less: payments received', '- ' + money(sum.paid - sum.advance)]) : ''}
${row(['Balance due', money(Math.max(0, sum.due))], 'due')}
</tbody></table>
${pays.length ? `<div class="sec">Payments</div><table><thead><tr><th>Date</th><th>Type</th><th>Mode</th><th>Amount</th></tr></thead><tbody>
${pays.map((p) => row([esc(fmtDateTime(p.receivedAt)), p.kind === 'advance' ? 'Advance' : 'Payment', esc(p.mode), money(p.amount)])).join('')}</tbody></table>` : ''}
<div class="foot">${esc(s.billFooter)}<br><small>This is a computer generated bill.</small></div>
</div></body></html>`
}
