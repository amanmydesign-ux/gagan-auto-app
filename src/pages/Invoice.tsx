import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, MessageCircle, Printer, Share2 } from 'lucide-react'
import { useStore } from '../lib/store'
import { billHtml, logoDataUrl } from '../lib/bill'
import { summarize } from '../lib/calc'
import { billMessage } from '../lib/messages'
import { caseLabel } from '../lib/util'
import { Button, Empty } from '../components/ui'
import { useCaseActions } from '../components/caseActions'

export default function Invoice() {
  const { id } = useParams()
  const store = useStore()
  const actions = useCaseActions()
  const frame = useRef<HTMLIFrameElement>(null)
  const [logo, setLogo] = useState('')
  const c = store.db.cases.find((x) => x.id === id)
  useEffect(() => {
    void logoDataUrl(store.db).then(setLogo)
  }, [store.db])
  if (!c) return <Empty text="Case not found" />
  const html = billHtml(store.db, c, logo)

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Link to={`/case/${c.id}`} className="mr-auto flex items-center gap-1 text-sm font-medium text-gray-600">
          <ArrowLeft className="h-4 w-4" /> {caseLabel(c.caseNo)}
        </Link>
        <Button variant="outline" onClick={() => frame.current?.contentWindow?.print()}>
          <Printer className="h-4 w-4" /> Print / PDF
        </Button>
        {'share' in navigator && (
          <Button variant="outline" onClick={() => void navigator.share({ title: caseLabel(c.caseNo), text: billMessage(store.db.settings, c, summarize(store.db, c)).text }).catch(() => {})}>
            <Share2 className="h-4 w-4" /> Share
          </Button>
        )}
        <Button variant="success" onClick={() => void actions.sendBill([c])}>
          <MessageCircle className="h-4 w-4" /> WhatsApp
        </Button>
      </div>
      <iframe ref={frame} title="Bill" srcDoc={html} className="h-[75dvh] w-full rounded-2xl border border-gray-200 bg-white shadow-sm" />
    </div>
  )
}
