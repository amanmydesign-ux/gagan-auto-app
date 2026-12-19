import { useMemo, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useStore } from '../lib/store'
import type { Case } from '../lib/types'
import { money, num } from '../lib/util'
import { Button, Field, useToast } from './ui'

/** Quick entry for a part given out for a case. Stays open for the next item. */
export default function ItemForm({ c, onAdded }: { c: Case; onAdded?: () => void }) {
  const store = useStore()
  const toast = useToast()
  const [name, setName] = useState('')
  const [qty, setQty] = useState(1)
  const [rate, setRate] = useState('')
  const [mech, setMech] = useState(() => c.mechanicCode || localStorage.getItem('ga.lastMech') || '')
  const nameRef = useRef<HTMLInputElement>(null)

  // Earlier part names with their last rate, for quick fill.
  const known = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of [...store.db.items].sort((a, b) => a.addedAt - b.addedAt)) if (!i.deleted) m.set(i.name, i.rate)
    return m
  }, [store.db.items])

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return toast('Enter the part / item name', 'err')
    store.addItem(c.id, { name: name.trim(), qty: qty || 1, rate: num(rate), mechanicCode: mech || undefined })
    toast(`Added ${qty} × ${name.trim()}${num(rate) ? ' = ' + money(qty * num(rate)) : ''}`)
    if (mech) localStorage.setItem('ga.lastMech', mech)
    setName('')
    setQty(1)
    setRate('')
    nameRef.current?.focus()
    onAdded?.()
  }

  return (
    <form onSubmit={add} className="space-y-3">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">Part / item name</span>
        <input
          ref={nameRef}
          list="ga-parts"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            const r = known.get(e.target.value)
            if (r !== undefined && !rate) setRate(String(r))
          }}
          placeholder="e.g. Engine oil 1L, Brake pad"
          className="h-12 w-full rounded-xl border border-gray-300 bg-white px-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
          autoFocus
        />
        <datalist id="ga-parts">
          {[...known.keys()].map((k) => (
            <option key={k} value={k} />
          ))}
        </datalist>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <span className="mb-1 block text-sm font-medium text-gray-700">Qty</span>
          <div className="flex h-11 items-center rounded-xl border border-gray-300 bg-white">
            <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3" aria-label="Less">
              <Minus className="h-4 w-4" />
            </button>
            <input
              value={qty}
              onChange={(e) => setQty(Math.max(0, num(e.target.value)))}
              inputMode="decimal"
              className="w-full min-w-0 text-center text-base font-semibold outline-none"
              aria-label="Quantity"
            />
            <button type="button" onClick={() => setQty((q) => q + 1)} className="px-3" aria-label="More">
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
        <Field label="Rate (₹)" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="can add later" />
      </div>
      <MechanicPicker label="Given to mechanic" value={mech} onChange={setMech} />
      <Button type="submit" variant="accent" size="lg" className="w-full">
        <Plus className="h-5 w-5" /> Add item {num(rate) ? `· ${money(qty * num(rate))}` : ''}
      </Button>
    </form>
  )
}

export function MechanicPicker({ label, value, onChange }: { label: string; value: string; onChange: (code: string) => void }) {
  const { db } = useStore()
  const mechanics = db.mechanics.filter((m) => m.active).sort((a, b) => a.code.localeCompare(b.code))
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      <div className="flex flex-wrap gap-2">
        {mechanics.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onChange(value === m.code ? '' : m.code)}
            title={m.name}
            className={`h-10 min-w-12 rounded-xl border px-3 text-sm font-semibold ${value === m.code ? 'border-accent bg-accent text-white' : 'border-gray-300 bg-white'}`}
          >
            {m.code}
            <span className="ml-1 hidden font-normal sm:inline">{m.name !== m.code && `· ${m.name.split(' ')[0]}`}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
