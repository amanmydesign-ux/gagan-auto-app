import { useState } from 'react'
import { ShieldCheck, UserCog } from 'lucide-react'
import { EXPIRED_KEY, useStore } from '../lib/store'
import { Button, Modal, PinPad, useToast } from '../components/ui'
import { InstallButton } from '../components/Layout'

export default function Login() {
  const store = useStore()
  const toast = useToast()
  const [userId, setUserId] = useState(store.db.users[0]?.id ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [sending, setSending] = useState(false)
  const user = store.db.users.find((u) => u.id === userId)

  return (
    <div className="flex min-h-dvh flex-col bg-gradient-to-b from-brand to-brand-900 md:flex-row">
      <div className="flex flex-col items-center justify-center gap-3 px-6 pb-6 pt-[max(2.5rem,env(safe-area-inset-top))] text-center text-white md:w-1/2 md:pb-10">
        <img src={store.db.settings.logo || import.meta.env.BASE_URL + 'logo.png'} alt="Gagan Auto Centre" className="h-32 w-32 rounded-3xl bg-white object-contain shadow-xl md:h-48 md:w-48" />
        <h1 className="text-2xl font-bold md:text-3xl">{store.db.settings.businessName}</h1>
        <p className="text-gray-300">{store.db.settings.tagline}</p>
        <div className="hidden w-56 md:block">
          <InstallButton />
        </div>
      </div>
      <div className="flex flex-1 items-start justify-center rounded-t-[2rem] bg-white px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 md:items-center md:rounded-none md:rounded-l-[2.5rem]">
        <div className="w-full max-w-sm">
          {localStorage.getItem(EXPIRED_KEY) && (
            <p className="mb-3 rounded-xl bg-amber-50 p-3 text-center text-sm text-amber-800">For safety, everyone logs in again every 2 hours.</p>
          )}
          <h2 className="mb-3 text-center text-lg font-bold">Who is logging in?</h2>
          <div className="mb-5 grid grid-cols-3 gap-2">
            {store.db.users.map((u) => (
              <button
                key={u.id}
                onClick={() => {
                  setUserId(u.id)
                  setError('')
                }}
                className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-3 text-sm font-semibold ${userId === u.id ? 'border-accent bg-accent-50 text-accent-600' : 'border-gray-200'}`}
              >
                {u.role === 'admin' ? <ShieldCheck className="h-6 w-6" /> : <UserCog className="h-6 w-6" />}
                {u.name}
                <span className="text-[11px] font-normal capitalize text-gray-500">{u.role}</span>
              </button>
            ))}
          </div>
          <p className="mb-3 text-center text-sm text-gray-600">Enter 4-digit PIN for {user?.name}</p>
          <PinPad
            key={userId}
            busy={busy}
            error={error}
            onComplete={async (pin) => {
              setBusy(true)
              setError('')
              const err = await store.login(userId, pin)
              setBusy(false)
              if (err) setError(err)
            }}
          />
          <button onClick={() => setForgot(true)} className="mx-auto mt-5 block text-sm font-medium text-accent-600 hover:underline">
            Forgot PIN?
          </button>
          <div className="mt-4 md:hidden">
            <InstallButton />
          </div>
        </div>
      </div>
      <Modal open={forgot} onClose={() => setForgot(false)} title="Reset PIN">
        {store.backendUrl ? (
          <>
            <p className="mb-4 text-sm text-gray-700">
              A new temporary PIN for <b>{user?.name}</b> will be emailed to the Google account where the data sheet is stored. Log in with it and set a new PIN.
            </p>
            <Button
              className="w-full"
              loading={sending}
              onClick={async () => {
                setSending(true)
                try {
                  const r = await store.backend<{ sentTo: string }>('resetPin', { userId })
                  toast(`New PIN sent to ${r.sentTo}`)
                  setForgot(false)
                } catch (e) {
                  toast((e as Error).message, 'err')
                }
                setSending(false)
              }}
            >
              Email me a new PIN
            </Button>
          </>
        ) : (
          <p className="text-sm text-gray-700">
            PIN reset by email works after the Google Sheets backend is connected in Settings. Until then, ask an admin to set a new PIN for you from Settings → Users & PINs. The first-time PIN for every user is <b>1234</b>.
          </p>
        )}
      </Modal>
    </div>
  )
}
