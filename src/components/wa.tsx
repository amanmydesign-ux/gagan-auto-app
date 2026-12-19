import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { CheckCircle2, MessageCircle } from 'lucide-react'
import { useStore } from '../lib/store'
import type { WaMsg } from '../lib/messages'
import { waNumber } from '../lib/util'
import { Button, Modal, useToast } from './ui'

export const waLink = (to: string, text: string) => `https://wa.me/${waNumber(to)}?text=${encodeURIComponent(text)}`

type Send = (msgs: WaMsg[]) => Promise<void>
const WaCtx = createContext<Send>(async () => {})
export const useWhatsApp = () => useContext(WaCtx)

/**
 * Sends WhatsApp messages. With the Meta WhatsApp Cloud API set up on the
 * Google backend, messages go out automatically. Without it, WhatsApp opens
 * with the message typed in, ready to send.
 */
export function WhatsAppProvider({ children }: { children: ReactNode }) {
  const store = useStore()
  const toast = useToast()
  const [links, setLinks] = useState<WaMsg[] | null>(null)
  const [opened, setOpened] = useState<Set<number>>(new Set())

  const send = useCallback<Send>(
    async (msgs) => {
      const valid = msgs.filter((m) => waNumber(m.to).length >= 11)
      if (valid.length < msgs.length) toast(`${msgs.length - valid.length} message(s) skipped: WhatsApp number missing or wrong`, 'err')
      if (!valid.length) return
      if (store.backendUrl && store.meta.waConfigured) {
        try {
          const res = await store.backend<{ results: { ok: boolean; error?: string }[] }>('whatsapp', { messages: valid })
          const fails = res.results.filter((r) => !r.ok)
          if (fails.length) toast(`WhatsApp: ${valid.length - fails.length} sent, ${fails.length} failed (${fails[0].error})`, 'err')
          else toast(`WhatsApp: ${valid.length} message${valid.length > 1 ? 's' : ''} sent`)
          return
        } catch (e) {
          toast('Automatic WhatsApp failed: ' + (e as Error).message + '. Opening WhatsApp instead.', 'err')
        }
      }
      if (valid.length === 1) {
        const w = window.open(waLink(valid[0].to, valid[0].text), '_blank')
        if (w) return
      }
      setOpened(new Set())
      setLinks(valid)
    },
    [store, toast],
  )

  return (
    <WaCtx.Provider value={send}>
      {children}
      <Modal open={!!links} onClose={() => setLinks(null)} title="Send on WhatsApp" wide>
        <p className="-mt-2 mb-3 text-sm text-gray-600">
          Automatic sending is not set up yet, so tap each one to open WhatsApp with the message ready. To send automatically, connect the Meta WhatsApp Cloud API in Settings.
        </p>
        <div className="space-y-2">
          {links?.map((m, i) => (
            <a
              key={i}
              href={waLink(m.to, m.text)}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpened((s) => new Set(s).add(i))}
              className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 p-3 hover:bg-green-50"
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold">{m.text.split('\n')[0].replace('Namaste ', '').replace(',', '')}</span>
                <span className="text-sm text-gray-500">+{waNumber(m.to)}</span>
              </span>
              {opened.has(i) ? <CheckCircle2 className="h-6 w-6 shrink-0 text-green-600" /> : <MessageCircle className="h-6 w-6 shrink-0 text-green-600" />}
            </a>
          ))}
        </div>
        <Button variant="outline" className="mt-4 w-full" onClick={() => setLinks(null)}>
          Done
        </Button>
      </Modal>
    </WaCtx.Provider>
  )
}
