import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Car, Search } from 'lucide-react'
import { useStore } from '../lib/store'
import { summarize } from '../lib/calc'
import { caseLabel, money } from '../lib/util'
import { Card, Empty, PageHeader } from '../components/ui'
import ItemForm from '../components/ItemForm'
import { ItemsTable } from './CaseDetail'

export default function AddItem() {
  const { caseId } = useParams()
  const { db } = useStore()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const open = useMemo(() => db.cases.filter((c) => c.status === 'open').sort((a, b) => b.caseNo - a.caseNo), [db.cases])
  const c = caseId ? db.cases.find((x) => x.id === caseId) : undefined

  if (c) {
    const s = summarize(db, c)
    return (
      <div>
        <button onClick={() => navigate('/add-item')} className="mb-3 flex items-center gap-1 text-sm font-medium text-gray-600">
          <ArrowLeft className="h-4 w-4" /> Choose another case
        </button>
        <PageHeader
          title={`Add item · ${caseLabel(c.caseNo)}`}
          subtitle={
            <>
              {c.vehicleNo} · {c.vehicleName} · {c.ownerName} ·{' '}
              <Link to={`/case/${c.id}`} className="font-medium text-accent-600 hover:underline">
                open case
              </Link>
            </>
          }
        />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_1fr]">
          <Card>
            <ItemForm c={c} />
          </Card>
          <Card>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-bold">Items in this case</h2>
              <span className="font-bold">{money(s.partsTotal)}</span>
            </div>
            <ItemsTable c={c} editable />
          </Card>
        </div>
      </div>
    )
  }

  const t = q.trim().toLowerCase()
  const list = t ? open.filter((c) => [c.vehicleNo, c.ownerName, c.vehicleName, caseLabel(c.caseNo)].some((v) => v.toLowerCase().includes(t))) : open
  return (
    <div>
      <PageHeader title="Add item in case" subtitle="Tap the vehicle the part is for" />
      <label className="relative mb-3 block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search vehicle no, owner, case no…"
          className="h-12 w-full rounded-xl border border-gray-300 bg-white pl-9 pr-3 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
        />
      </label>
      {!list.length ? (
        <Empty icon={<Car className="h-10 w-10 text-gray-300" />} text={open.length ? 'No open case matches' : 'No open case. Register a vehicle first.'} action={<Link to="/new" className="font-semibold text-accent-600">Register vehicle</Link>} />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((c) => (
            <Link key={c.id} to={`/add-item/${c.id}`} className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm hover:border-accent">
              {c.photo ? <img src={c.photo} alt="" className="h-14 w-14 rounded-xl object-cover" /> : <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-gray-100"><Car className="h-6 w-6 text-gray-400" /></span>}
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-bold leading-tight">{c.vehicleNo}</span>
                <span className="block truncate text-sm text-gray-600">
                  {c.vehicleName} · {c.ownerName}
                </span>
                <span className="text-xs font-bold text-accent-600">{caseLabel(c.caseNo)}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
