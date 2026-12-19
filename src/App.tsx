import { useState } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { StoreProvider, useStore } from './lib/store'
import { Modal, PinPad, ToastProvider, useToast } from './components/ui'
import { WhatsAppProvider } from './components/wa'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import NewCase from './pages/NewCase'
import AddItem from './pages/AddItem'
import CaseDetail from './pages/CaseDetail'
import Billing from './pages/Billing'
import Invoice from './pages/Invoice'
import Approvals from './pages/Approvals'
import Settings from './pages/Settings'
import MechanicPay from './pages/MechanicPay'
import { AdvanceReceived, AllCases, Completed, OpenCases, PendingPayment, ReceivePayment } from './pages/Lists'

function FirstPin() {
  const store = useStore()
  const toast = useToast()
  const [first, setFirst] = useState<string | null>(null)
  const [err, setErr] = useState('')
  if (!store.user?.mustChangePin) return null
  return (
    <Modal open onClose={() => {}} title={first ? 'Enter the new PIN again' : 'Set your own 4-digit PIN'}>
      <p className="-mt-2 mb-4 text-sm text-gray-600">You logged in with the first-time PIN. Choose a new PIN that only you know.</p>
      <PinPad
        key={first ?? 'a'}
        error={err}
        onComplete={async (pin) => {
          if (!first) {
            if (pin === '1234') return setErr('Choose a PIN other than 1234')
            setErr('')
            return setFirst(pin)
          }
          if (pin !== first) {
            setFirst(null)
            return setErr('PINs did not match, start again')
          }
          try {
            await store.setPin(store.user!.id, pin)
            toast('PIN saved')
          } catch (e) {
            setFirst(null)
            setErr((e as Error).message)
          }
        }}
      />
    </Modal>
  )
}

function Shell() {
  const { user } = useStore()
  if (!user) return <Login />
  const admin = user.role === 'admin'
  return (
    <WhatsAppProvider>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="new" element={<NewCase />} />
            <Route path="add-item" element={<AddItem />} />
            <Route path="add-item/:caseId" element={<AddItem />} />
            <Route path="open" element={<OpenCases />} />
            <Route path="pending" element={<PendingPayment />} />
            <Route path="completed" element={<Completed />} />
            <Route path="receive" element={<ReceivePayment />} />
            <Route path="advance" element={<AdvanceReceived />} />
            <Route path="all" element={<AllCases />} />
            <Route path="approvals" element={admin ? <Approvals /> : <Navigate to="/" />} />
            <Route path="settings" element={<Settings />} />
            <Route path="mechanics" element={admin ? <MechanicPay /> : <Navigate to="/" />} />
            <Route path="case/:id" element={<CaseDetail />} />
            <Route path="case/:id/bill" element={<Billing />} />
            <Route path="case/:id/invoice" element={<Invoice />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Route>
        </Routes>
      </HashRouter>
      <FirstPin />
    </WhatsAppProvider>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </ToastProvider>
  )
}
