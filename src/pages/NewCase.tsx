import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Camera, ImagePlus, Trash2 } from 'lucide-react'
import { useStore } from '../lib/store'
import type { PayMode } from '../lib/types'
import { caseLabel, compressImage, num } from '../lib/util'
import { Button, Card, Field, PageHeader, useToast } from '../components/ui'
import { ModePicker } from '../components/caseActions'
import { MechanicPicker } from '../components/ItemForm'

export function PhotoInput({ value, onChange }: { value?: string; onChange: (v?: string) => void }) {
  const cam = useRef<HTMLInputElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const pick = async (f?: File) => {
    if (!f) return
    try {
      onChange(await compressImage(f))
    } catch {
      toast('Could not read that photo', 'err')
    }
  }
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-gray-700">Vehicle photo</span>
      {value ? (
        <div className="relative w-full max-w-sm">
          <img src={value} alt="Vehicle" className="aspect-[4/3] w-full rounded-2xl object-cover" />
          <button type="button" onClick={() => onChange(undefined)} className="absolute right-2 top-2 rounded-full bg-white/90 p-2 text-red-600 shadow" aria-label="Remove photo">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
          <Button type="button" variant="outline" size="lg" onClick={() => cam.current?.click()}>
            <Camera className="h-5 w-5" /> Click photo
          </Button>
          <Button type="button" variant="outline" size="lg" onClick={() => file.current?.click()}>
            <ImagePlus className="h-5 w-5" /> Upload
          </Button>
        </div>
      )}
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void pick(e.target.files?.[0])} />
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />
    </div>
  )
}

export default function NewCase() {
  const store = useStore()
  const toast = useToast()
  const navigate = useNavigate()
  const [f, setF] = useState({ ownerName: '', whatsapp: '', vehicleName: '', vehicleNo: '', notes: '' })
  const [photo, setPhoto] = useState<string>()
  const [advance, setAdvance] = useState('')
  const [mode, setMode] = useState<PayMode>('Cash')
  const [mech, setMech] = useState('')
  const nextNo = store.db.cases.reduce((m, c) => Math.max(m, c.caseNo), 0) + 1
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    const digits = f.whatsapp.replace(/\D/g, '')
    if (!f.ownerName.trim() || !f.vehicleNo.trim()) return toast('Owner name and vehicle number are required', 'err')
    if (digits.length < 10) return toast('Enter a valid 10-digit WhatsApp number', 'err')
    const c = store.createCase(
      { ownerName: f.ownerName.trim(), whatsapp: digits, vehicleName: f.vehicleName.trim(), vehicleNo: f.vehicleNo.trim(), mechanicCode: mech || undefined, photo, notes: f.notes.trim() || undefined },
      num(advance) > 0 ? { amount: num(advance), mode } : undefined,
    )
    toast(`Case ${caseLabel(c.caseNo)} registered`)
    navigate(`/case/${c.id}?added=1`, { replace: true })
  }

  return (
    <form onSubmit={save}>
      <PageHeader title="Register vehicle" subtitle={<>New case no. <b className="text-accent-600">{caseLabel(nextNo)}</b></>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          <Field label="1. Name of owner *" value={f.ownerName} onChange={set('ownerName')} autoComplete="name" required />
          <Field label="2. WhatsApp no. *" value={f.whatsapp} onChange={set('whatsapp')} inputMode="tel" placeholder="10-digit mobile number" required />
          <Field label="3. Vehicle name" value={f.vehicleName} onChange={set('vehicleName')} placeholder="e.g. Maruti Swift, Bolero" />
          <Field label="4. Vehicle no. *" value={f.vehicleNo} onChange={(e) => setF({ ...f, vehicleNo: e.target.value.toUpperCase() })} placeholder="e.g. PB10AB1234" required />
          <Field label="Work / complaint notes (optional)" value={f.notes} onChange={set('notes')} />
          <MechanicPicker label="Assign mechanic" value={mech} onChange={setMech} />
        </Card>
        <div className="space-y-4">
          <Card>
            <PhotoInput value={photo} onChange={setPhoto} />
          </Card>
          <Card className="space-y-3">
            <Field label="6. Advance amount (₹)" inputMode="decimal" value={advance} onChange={(e) => setAdvance(e.target.value)} placeholder="0" />
            {num(advance) > 0 && <ModePicker value={mode} onChange={setMode} />}
          </Card>
          <Button type="submit" variant="accent" size="lg" className="w-full">
            Register case {caseLabel(nextNo)}
          </Button>
        </div>
      </div>
    </form>
  )
}
