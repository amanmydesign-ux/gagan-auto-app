import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, FolderOpen, HandCoins, IndianRupee, PackagePlus, PlusCircle, Wallet } from 'lucide-react'
import { useStore } from '../lib/store'
import { summarize } from '../lib/calc'
import { caseLabel, money } from '../lib/util'
import { Card, PageHeader } from '../components/ui'

export default function Dashboard() {
  const { db, user } = useStore()
  const stats = useMemo(() => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const open = db.cases.filter((c) => c.status === 'open')
    const billed = db.cases.filter((c) => c.status === 'billed')
    const due = billed.reduce((t, c) => t + Math.max(0, summarize(db, c).due), 0)
    const today = db.payments.filter((p) => p.status === 'approved' && p.receivedAt >= start.getTime()).reduce((t, p) => t + p.amount, 0)
    const approvals = db.payments.filter((p) => p.status === 'pending').length
    const advance = open.filter((c) => summarize(db, c).paid > 0)
    const advanceAmt = advance.reduce((t, c) => t + summarize(db, c).paid, 0)
    return { open, billed, due, today, approvals, advance, advanceAmt }
  }, [db])

  const tiles = [
    { to: '/open', label: 'Open cases', value: stats.open.length, icon: <FolderOpen className="h-6 w-6" />, tone: 'bg-blue-50 text-blue-700' },
    { to: '/advance', label: 'Advance / partial received', value: `${stats.advance.length} · ${money(stats.advanceAmt)}`, icon: <HandCoins className="h-6 w-6" />, tone: 'bg-emerald-50 text-emerald-700' },
    { to: '/pending', label: 'Pending payment', value: `${stats.billed.length} · ${money(stats.due)}`, icon: <Wallet className="h-6 w-6" />, tone: 'bg-accent-50 text-accent-600' },
    { to: '/approvals', label: 'Waiting approval', value: stats.approvals, icon: <BadgeCheck className="h-6 w-6" />, tone: 'bg-amber-50 text-amber-700', adminOnly: true },
    { to: '/all', label: 'Received today', value: money(stats.today), icon: <IndianRupee className="h-6 w-6" />, tone: 'bg-green-50 text-green-700' },
  ].filter((t) => !t.adminOnly || user?.role === 'admin')

  return (
    <div>
      <PageHeader title={`Namaste, ${user?.name} 🙏`} subtitle={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {tiles.map((t) => (
          <Link key={t.label} to={t.to} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm hover:shadow">
            <div className={`mb-2 inline-flex rounded-xl p-2 ${t.tone}`}>{t.icon}</div>
            <div className="text-lg font-bold sm:text-2xl">{t.value}</div>
            <div className="text-sm text-gray-500">{t.label}</div>
          </Link>
        ))}
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Link to="/new" className="flex items-center gap-4 rounded-2xl bg-brand p-5 text-white shadow hover:bg-brand-600">
          <PlusCircle className="h-10 w-10 shrink-0" />
          <div>
            <div className="text-lg font-bold">Register new vehicle</div>
            <div className="text-sm text-gray-300">New case with owner, vehicle, photo & advance</div>
          </div>
        </Link>
        <Link to="/add-item" className="flex items-center gap-4 rounded-2xl bg-accent p-5 text-white shadow hover:bg-accent-600">
          <PackagePlus className="h-10 w-10 shrink-0" />
          <div>
            <div className="text-lg font-bold">Add item in case</div>
            <div className="text-sm text-white/80">Parts given to a mechanic for an open case</div>
          </div>
        </Link>
        <Link to="/receive" className="flex items-center gap-4 rounded-2xl bg-green-600 p-5 text-white shadow hover:bg-green-700 sm:col-span-2 xl:col-span-1">
          <IndianRupee className="h-10 w-10 shrink-0" />
          <div>
            <div className="text-lg font-bold">Receive payment</div>
            <div className="text-sm text-white/80">Advance, part or full payment against a case</div>
          </div>
        </Link>
      </div>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">Vehicles in workshop</h2>
          <Link to="/open" className="text-sm font-medium text-accent-600 hover:underline">
            View all
          </Link>
        </div>
        {stats.open.length ? (
          <div className="divide-y divide-gray-100">
            {[...stats.open]
              .sort((a, b) => b.caseNo - a.caseNo)
              .slice(0, 8)
              .map((c) => {
                const s = summarize(db, c)
                return (
                  <Link key={c.id} to={`/case/${c.id}`} className="flex items-center gap-3 py-2.5 hover:bg-gray-50">
                    <span className="w-16 shrink-0 text-xs font-bold text-accent-600">{caseLabel(c.caseNo)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{c.vehicleNo}</span>
                      <span className="block truncate text-xs text-gray-500">
                        {c.ownerName} · {c.vehicleName}
                      </span>
                    </span>
                    <span className="text-sm font-semibold">{money(s.grandTotal)}</span>
                  </Link>
                )
              })}
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-gray-500">No vehicle in the workshop right now.</p>
        )}
      </Card>
    </div>
  )
}
