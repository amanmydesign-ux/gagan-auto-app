import { useRef, useState, type ReactNode } from 'react'
import { Cloud, Database, Download, ImagePlus, KeyRound, MessageCircle, Plus, Smartphone, Store, Upload, Users, Wrench } from 'lucide-react'
import { useStore } from '../lib/store'
import type { DB, Mechanic } from '../lib/types'
import { compressImage, downloadText, fmtDateTime, uid } from '../lib/util'
import { Badge, Button, Card, Field, Modal, PageHeader, PinPad, useToast } from '../components/ui'
import { InstallButton } from '../components/Layout'
import { useDeviceType, useInstall } from '../lib/pwa'

const SETUP_GUIDE = 'https://github.com/amanmydesign-ux/gagan-auto-app/blob/main/apps-script/README.md'

function Section({ icon, title, children, badge }: { icon: ReactNode; title: string; children: ReactNode; badge?: ReactNode }) {
  return (
    <Card>
      <div className="mb-3 flex items-center gap-2">
        <span className="rounded-lg bg-accent-50 p-1.5 text-accent-600">{icon}</span>
        <h2 className="flex-1 font-bold">{title}</h2>
        {badge}
      </div>
      {children}
    </Card>
  )
}

export default function Settings() {
  const store = useStore()
  const isAdmin = store.user?.role === 'admin'
  return (
    <div>
      <PageHeader title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <PinSection />
          {isAdmin && <BusinessSection />}
          {isAdmin && <MechanicsSection />}
          <AppSection />
        </div>
        <div className="space-y-4">
          <BackendSection />
          {isAdmin && <WhatsAppSection />}
          {isAdmin && <BackupSection />}
        </div>
      </div>
    </div>
  )
}

function PinSection() {
  const store = useStore()
  const toast = useToast()
  const [target, setTarget] = useState<string | null>(null)
  const [first, setFirst] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const isAdmin = store.user?.role === 'admin'
  const users = isAdmin ? store.db.users : store.db.users.filter((u) => u.id === store.user?.id)
  const close = () => {
    setTarget(null)
    setFirst(null)
    setErr('')
  }
  return (
    <Section icon={<Users className="h-4 w-4" />} title="Users & PINs">
      <div className="divide-y divide-gray-100">
        {users.map((u) => (
          <div key={u.id} className="flex items-center justify-between py-2">
            <div>
              <div className="font-medium">
                {u.name} {u.id === store.user?.id && <span className="text-xs text-gray-500">(you)</span>}
              </div>
              <div className="text-xs capitalize text-gray-500">
                {u.role} {u.mustChangePin && <Badge tone="amber">first-time PIN</Badge>}
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={() => setTarget(u.id)}>
              <KeyRound className="h-4 w-4" /> {u.id === store.user?.id ? 'Change my PIN' : 'Set PIN'}
            </Button>
          </div>
        ))}
      </div>
      <Modal open={!!target} onClose={close} title={first ? 'Enter the new PIN again' : `New 4-digit PIN for ${store.db.users.find((u) => u.id === target)?.name}`}>
        <PinPad
          key={first ?? 'first'}
          error={err}
          onComplete={async (pin) => {
            if (!first) return setFirst(pin)
            if (pin !== first) {
              setFirst(null)
              return setErr('PINs did not match, start again')
            }
            try {
              await store.setPin(target!, pin)
              toast('PIN changed')
              close()
            } catch (e) {
              setErr((e as Error).message)
              setFirst(null)
            }
          }}
        />
      </Modal>
    </Section>
  )
}

function BusinessSection() {
  const store = useStore()
  const toast = useToast()
  const [f, setF] = useState(store.db.settings)
  const logoRef = useRef<HTMLInputElement>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  return (
    <Section icon={<Store className="h-4 w-4" />} title="Business & bill">
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <img src={f.logo || import.meta.env.BASE_URL + 'logo.png'} alt="Logo" className="h-16 w-16 rounded-xl border object-contain" />
          <Button size="sm" variant="outline" onClick={() => logoRef.current?.click()}>
            <ImagePlus className="h-4 w-4" /> Change logo
          </Button>
          {f.logo && (
            <Button size="sm" variant="ghost" onClick={() => setF({ ...f, logo: '' })}>
              Use default
            </Button>
          )}
          <input
            ref={logoRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (file) setF({ ...f, logo: await compressImage(file, 360, 0.9, 'image/png') })
            }}
          />
        </div>
        <Field label="Business name" value={f.businessName} onChange={set('businessName')} />
        <Field label="Tagline" value={f.tagline} onChange={set('tagline')} />
        <Field label="Address" value={f.address} onChange={set('address')} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phone" value={f.phone} onChange={set('phone')} inputMode="tel" />
          <Field label="GSTIN (optional)" value={f.gstin} onChange={set('gstin')} />
        </div>
        <Field label="Bill footer / thank-you note" value={f.billFooter} onChange={set('billFooter')} />
        <label className="flex items-center gap-3 rounded-xl bg-gray-50 p-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-[#e8571e]" checked={f.requireAdminPinForBill} onChange={(e) => setF({ ...f, requireAdminPinForBill: e.target.checked })} />
          Ask for an admin PIN to generate a final bill (recommended)
        </label>
        <Button
          className="w-full"
          onClick={() => {
            store.saveSettings(f)
            toast('Saved')
          }}
        >
          Save
        </Button>
      </div>
    </Section>
  )
}

function MechanicsSection() {
  const store = useStore()
  const [edit, setEdit] = useState<Mechanic | null>(null)
  const list = [...store.db.mechanics].sort((a, b) => a.code.localeCompare(b.code))
  return (
    <Section icon={<Wrench className="h-4 w-4" />} title="Mechanics" badge={<span className="text-xs text-gray-500">Names stay private; bills show only the code</span>}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {list.map((m) => (
          <button key={m.id} onClick={() => setEdit(m)} className={`rounded-xl border p-2 text-left text-sm ${m.active ? 'border-gray-200' : 'border-dashed border-gray-300 opacity-50'}`}>
            <div className="font-bold text-accent-600">{m.code}</div>
            <div className="truncate">{m.name}</div>
          </button>
        ))}
        <button
          onClick={() => setEdit({ id: uid(), code: 'M' + String(list.length + 1).padStart(2, '0'), name: '', active: true, updatedAt: 0 })}
          className="flex items-center justify-center gap-1 rounded-xl border border-dashed border-gray-300 p-2 text-sm text-gray-600"
        >
          <Plus className="h-4 w-4" /> Add
        </button>
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Mechanic">
        {edit && (
          <div className="space-y-3">
            <Field label="Code (printed on bill)" value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} />
            <Field label="Name (never printed)" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <Field
              label="Gagan Auto share of labour (%)"
              inputMode="decimal"
              value={edit.sharePercent ?? ''}
              onChange={(e) => setEdit({ ...edit, sharePercent: e.target.value === '' ? undefined : Number(e.target.value) || 0 })}
              hint="Default for Mechanic payments. Can be changed per case there, as % or ₹."
            />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-[#e8571e]" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
              Working now (show in lists)
            </label>
            <Button
              className="w-full"
              onClick={() => {
                store.saveMechanic(edit)
                setEdit(null)
              }}
            >
              Save
            </Button>
          </div>
        )}
      </Modal>
    </Section>
  )
}

function BackendSection() {
  const store = useStore()
  const toast = useToast()
  const [url, setUrl] = useState(store.backendUrl)
  const [busy, setBusy] = useState(false)
  const isAdmin = store.user?.role === 'admin'
  return (
    <Section
      icon={<Cloud className="h-4 w-4" />}
      title="Google Sheets & Drive"
      badge={store.backendUrl ? <Badge tone={store.sync.error ? 'red' : 'green'}>{store.sync.error ? 'Offline' : 'Connected'}</Badge> : <Badge tone="amber">This device only</Badge>}
    >
      <p className="mb-3 text-sm text-gray-600">
        All data is saved in a Google Sheet in your Google Drive, so every phone and computer sees the same cases. Follow the{' '}
        <a href={SETUP_GUIDE} target="_blank" rel="noreferrer" className="font-medium text-accent-600 underline">
          5-minute setup guide
        </a>{' '}
        once, then paste the Web app URL here on each device.
      </p>
      <Field label="Web app URL" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec" disabled={!isAdmin && !!store.backendUrl} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await store.setBackendUrl(url)
              toast(url ? 'Connected to Google Sheets' : 'Disconnected')
            } catch (e) {
              toast('Could not connect: ' + (e as Error).message, 'err')
            }
            setBusy(false)
          }}
        >
          {store.backendUrl ? 'Save URL' : 'Connect'}
        </Button>
        {store.backendUrl && (
          <Button variant="outline" onClick={() => void store.syncNow()} loading={store.sync.syncing}>
            Sync now
          </Button>
        )}
      </div>
      {store.backendUrl && (
        <div className="mt-3 space-y-1 text-xs text-gray-500">
          {store.meta.ownerEmail && <div>Sheet owner (PIN reset emails go here): {store.meta.ownerEmail}</div>}
          <div>Last sync: {fmtDateTime(store.sync.lastSync)}</div>
          {store.sync.pending > 0 && <div>{store.sync.pending} change(s) waiting to upload</div>}
          {store.sync.error && <div className="text-red-600">Last error: {store.sync.error}</div>}
        </div>
      )}
    </Section>
  )
}

function WhatsAppSection() {
  const store = useStore()
  const toast = useToast()
  const [f, setF] = useState({ token: '', phoneId: '', apiVersion: 'v26.0', lang: 'en', tplBill: '', tplPayment: '', tplReminder: '' })
  const [test, setTest] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const connected = !!store.backendUrl
  return (
    <Section
      icon={<MessageCircle className="h-4 w-4" />}
      title="WhatsApp (Meta Cloud API)"
      badge={<Badge tone={store.meta.waConfigured ? 'green' : 'gray'}>{store.meta.waConfigured ? 'Automatic' : 'Manual (opens WhatsApp)'}</Badge>}
    >
      {!connected ? (
        <p className="text-sm text-gray-600">Connect Google Sheets first. Until then, the app opens WhatsApp with the message ready and you tap Send.</p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-gray-600">
            Get these from Meta Business → WhatsApp → API setup. The token is stored only inside your Google Apps Script, never in the app. Leave a field empty to keep its saved value.
          </p>
          <Field label="Permanent access token" type="password" value={f.token} onChange={set('token')} autoComplete="off" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone number ID" value={f.phoneId} onChange={set('phoneId')} />
            <Field label="Graph API version" value={f.apiVersion} onChange={set('apiVersion')} />
          </div>
          <p className="text-xs text-gray-500">
            Messages to customers who have not messaged you in 24 hours need approved templates. Enter the template names (see the setup guide for the exact text and variables). Empty = send as plain text.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Bill template" value={f.tplBill} onChange={set('tplBill')} placeholder="final_bill" />
            <Field label="Payment template" value={f.tplPayment} onChange={set('tplPayment')} placeholder="payment_received" />
            <Field label="Reminder template" value={f.tplReminder} onChange={set('tplReminder')} placeholder="payment_reminder" />
          </div>
          <Field label="Template language code" value={f.lang} onChange={set('lang')} />
          <Button
            className="w-full"
            loading={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await store.backend('saveWhatsApp', { config: f })
                await store.syncNow()
                toast('WhatsApp settings saved')
                setF({ ...f, token: '' })
              } catch (e) {
                toast((e as Error).message, 'err')
              }
              setBusy(false)
            }}
          >
            Save WhatsApp settings
          </Button>
          <div className="flex gap-2">
            <Field label="Send a test message to" value={test} onChange={(e) => setTest(e.target.value)} inputMode="tel" placeholder="10-digit number" className="flex-1" />
            <Button
              variant="outline"
              className="mt-6"
              onClick={async () => {
                try {
                  const r = await store.backend<{ results: { ok: boolean; error?: string }[] }>('whatsapp', {
                    messages: [{ caseId: 'test', to: test, kind: 'test', text: `Test message from ${store.db.settings.businessName} app ✅`, params: [] }],
                  })
                  if (r.results[0]?.ok) toast('Test message sent')
                  else toast('Failed: ' + r.results[0]?.error, 'err')
                } catch (e) {
                  toast((e as Error).message, 'err')
                }
              }}
            >
              Test
            </Button>
          </div>
        </div>
      )}
    </Section>
  )
}

function BackupSection() {
  const store = useStore()
  const toast = useToast()
  const [path, setPath] = useState(store.db.settings.backupPath)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <Section icon={<Database className="h-4 w-4" />} title="Backup">
      <p className="mb-3 text-sm text-gray-600">
        Every night at 12 AM a full JSON backup is saved in Google Drive under <b>{path || '…'}/Year/Month/Date</b>. The live data is also in the Google Sheet.
      </p>
      <Field label="Google Drive backup folder path" value={path} onChange={(e) => setPath(e.target.value)} hint="Folders are created if missing, e.g. Gagan Auto/Backups" />
      {store.meta.lastBackup && <p className="mt-2 text-xs text-gray-500">Last backup: {store.meta.lastBackup}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          onClick={() => {
            store.saveSettings({ backupPath: path.trim() })
            toast('Backup folder saved')
          }}
        >
          Save path
        </Button>
        <Button
          variant="outline"
          loading={busy}
          disabled={!store.backendUrl}
          onClick={async () => {
            setBusy(true)
            try {
              const r = await store.backend<{ file: string }>('backupNow')
              toast('Backup saved: ' + r.file)
              void store.syncNow()
            } catch (e) {
              toast((e as Error).message, 'err')
            }
            setBusy(false)
          }}
        >
          <Cloud className="h-4 w-4" /> Back up to Drive now
        </Button>
        <Button variant="outline" onClick={() => downloadText(`gagan-auto-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(store.db, null, 1))}>
          <Download className="h-4 w-4" /> Download JSON
        </Button>
        <Button variant="ghost" onClick={() => fileRef.current?.click()}>
          <Upload className="h-4 w-4" /> Restore JSON
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            try {
              const data = JSON.parse(await file.text()) as DB
              if (!Array.isArray(data.cases)) throw new Error('Not a Gagan Auto backup file')
              if (!confirm(`Restore ${data.cases.length} cases from this file? Current data on this device will be replaced.`)) return
              store.importDb(data)
              toast('Backup restored')
            } catch (err) {
              toast((err as Error).message, 'err')
            }
          }}
        />
      </div>
    </Section>
  )
}

function AppSection() {
  const device = useDeviceType()
  const { installed } = useInstall()
  return (
    <Section icon={<Smartphone className="h-4 w-4" />} title="App">
      <div className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-500">This device</span>
          <span className="capitalize">{device}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Installed as app</span>
          <span>{installed ? 'Yes' : 'No'}</span>
        </div>
        {!installed && (
          <div className="pt-2">
            <InstallButton />
          </div>
        )}
      </div>
    </Section>
  )
}
