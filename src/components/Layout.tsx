import { useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BadgeCheck,
  ClipboardList,
  CloudOff,
  Download,
  FolderOpen,
  HandCoins,
  Home,
  IndianRupee,
  ListChecks,
  LogOut,
  Menu,
  PackagePlus,
  PlusCircle,
  RefreshCw,
  Settings as SettingsIcon,
  Wallet,
  X,
} from 'lucide-react'
import { useStore } from '../lib/store'
import { isIOS, useDeviceType, useInstall } from '../lib/pwa'
import { Button, Modal } from './ui'

interface NavItem {
  to: string
  label: string
  icon: ReactNode
  adminOnly?: boolean
  badge?: number
}

export function useNav(): NavItem[] {
  const { db } = useStore()
  const pendingApprovals = db.payments.filter((p) => p.status === 'pending').length
  const open = db.cases.filter((c) => c.status === 'open').length
  const billed = db.cases.filter((c) => c.status === 'billed').length
  const advance = db.cases.filter((c) => c.status === 'open' && db.payments.some((p) => p.caseId === c.id && p.status === 'approved')).length
  return [
    { to: '/', label: 'Dashboard', icon: <Home className="h-5 w-5" /> },
    { to: '/new', label: 'New case', icon: <PlusCircle className="h-5 w-5" /> },
    { to: '/add-item', label: 'Add item', icon: <PackagePlus className="h-5 w-5" /> },
    { to: '/open', label: 'Open cases', icon: <FolderOpen className="h-5 w-5" />, badge: open },
    { to: '/receive', label: 'Receive payment', icon: <IndianRupee className="h-5 w-5" /> },
    { to: '/advance', label: 'Advance / partial received', icon: <HandCoins className="h-5 w-5" />, badge: advance },
    { to: '/pending', label: 'Pending payment', icon: <Wallet className="h-5 w-5" />, badge: billed },
    { to: '/approvals', label: 'Approvals', icon: <BadgeCheck className="h-5 w-5" />, adminOnly: true, badge: pendingApprovals },
    { to: '/all', label: 'All cases', icon: <ClipboardList className="h-5 w-5" /> },
    { to: '/settings', label: 'Settings', icon: <SettingsIcon className="h-5 w-5" /> },
  ]
}

function Logo({ small }: { small?: boolean }) {
  const { db } = useStore()
  return (
    <img
      src={db.settings.logo || import.meta.env.BASE_URL + 'logo.png'}
      alt={db.settings.businessName}
      className={`${small ? 'h-9 w-9' : 'h-11 w-11'} shrink-0 rounded-xl bg-white object-contain`}
    />
  )
}

export function InstallButton({ compact, icon, onDone }: { compact?: boolean; icon?: boolean; onDone?: () => void }) {
  const { installed, canPrompt, install } = useInstall()
  const [help, setHelp] = useState(false)
  if (installed) return null
  return (
    <>
      <button
        onClick={async () => {
          if (!(await install())) setHelp(true)
          else onDone?.()
        }}
        className={
          icon
            ? 'flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-white md:hidden'
            : compact
            ? 'flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold text-accent hover:bg-white/10'
            : 'flex w-full items-center gap-3 rounded-xl bg-accent px-3 py-2.5 text-sm font-semibold text-white shadow hover:bg-accent-600'
        }
        title="Install app"
      >
        <Download className="h-5 w-5" />
        <span className={icon ? 'hidden xs:inline' : ''}>{icon ? 'Install' : 'Install app'}</span>
      </button>
      <Modal open={help} onClose={() => setHelp(false)} title="Install Gagan Auto app">
        <InstallHelp canPrompt={canPrompt} />
        <Button className="mt-4 w-full" onClick={() => setHelp(false)}>
          OK
        </Button>
      </Modal>
    </>
  )
}

function InstallHelp({ canPrompt }: { canPrompt: boolean }) {
  if (isIOS())
    return (
      <ol className="list-decimal space-y-2 pl-5 text-sm text-gray-700">
        <li>Open this page in <b>Safari</b>.</li>
        <li>
          Tap the <b>Share</b> button (square with an arrow).
        </li>
        <li>
          Choose <b>Add to Home Screen</b>, then tap <b>Add</b>.
        </li>
      </ol>
    )
  return (
    <div className="space-y-2 text-sm text-gray-700">
      {!canPrompt && <p>Your browser has not offered the install option yet. You can install it from the browser menu:</p>}
      <ul className="list-disc space-y-2 pl-5">
        <li>
          <b>Chrome / Edge on computer:</b> click the install icon at the right end of the address bar, or menu ⋮ → <b>Cast, save and share → Install page as app</b>.
        </li>
        <li>
          <b>Chrome on Android:</b> menu ⋮ → <b>Add to Home screen</b> or <b>Install app</b>.
        </li>
        <li>
          <b>Samsung Internet:</b> menu ☰ → <b>Add page to → Home screen</b>.
        </li>
      </ul>
    </div>
  )
}

function SyncBadge({ dark }: { dark?: boolean }) {
  const { backendUrl, sync, syncNow } = useStore()
  if (!backendUrl)
    return (
      <NavLink to="/settings" title="Saved on this device only. Connect Google Sheets in Settings." className={`flex items-center gap-1 text-xs ${dark ? 'text-amber-300' : 'text-amber-700'}`}>
        <CloudOff className="h-4 w-4" /> <span className="hidden sm:inline">Device only</span>
      </NavLink>
    )
  const label = sync.syncing ? 'Syncing…' : sync.error ? 'Offline' : sync.pending ? `${sync.pending} to sync` : 'Synced'
  return (
    <button onClick={() => void syncNow()} title={sync.error || 'Sync with Google Sheets'} className={`flex items-center gap-1 text-xs ${sync.error ? 'text-red-400' : dark ? 'text-gray-300' : 'text-gray-600'}`}>
      <RefreshCw className={`h-4 w-4 ${sync.syncing ? 'animate-spin' : ''}`} /> <span className="hidden sm:inline">{label}</span>
    </button>
  )
}

export default function Layout() {
  const store = useStore()
  const nav = useNav().filter((n) => !n.adminOnly || store.user?.role === 'admin')
  const device = useDeviceType()
  const [drawer, setDrawer] = useState(false)
  const loc = useLocation()
  const navigate = useNavigate()
  const current = nav.find((n) => (n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to)))

  const link = (n: NavItem, mode: 'full' | 'rail' | 'drawer') => (
    <NavLink
      key={n.to}
      to={n.to}
      end={n.to === '/'}
      onClick={() => setDrawer(false)}
      className={({ isActive }) =>
        mode === 'rail'
          ? `relative flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-medium ${isActive ? 'bg-white/15 text-white' : 'text-gray-300 hover:bg-white/10'}`
          : `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
              isActive ? (mode === 'full' ? 'bg-white/15 text-white' : 'bg-accent-50 text-accent-600') : mode === 'full' ? 'text-gray-300 hover:bg-white/10' : 'text-gray-700 hover:bg-gray-100'
            }`
      }
    >
      {n.icon}
      <span className={mode === 'rail' ? 'text-center leading-tight' : 'flex-1'}>{n.label}</span>
      {!!n.badge && (
        <span className={`${mode === 'rail' ? 'absolute right-1 top-1' : ''} min-w-5 rounded-full bg-accent px-1.5 text-center text-[11px] font-bold text-white`}>{n.badge}</span>
      )}
    </NavLink>
  )

  return (
    <div className="flex min-h-dvh bg-gray-50" data-device={device}>
      {/* Desktop: full sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-brand p-3 lg:flex">
        <div className="mb-4 flex items-center gap-3 px-1 py-2">
          <Logo />
          <div className="min-w-0">
            <div className="truncate font-bold text-white">{store.db.settings.businessName}</div>
            <SyncBadge dark />
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto">{nav.map((n) => link(n, 'full'))}</nav>
        <div className="space-y-2 border-t border-white/10 pt-3">
          <InstallButton />
          <div className="flex items-center justify-between px-2 text-sm text-gray-300">
            <span>
              {store.user?.name} · <span className="capitalize">{store.user?.role}</span>
            </span>
            <button onClick={store.logout} title="Log out" className="rounded-lg p-2 hover:bg-white/10">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Tablet: icon rail */}
      <aside className="sticky top-0 hidden h-dvh w-[88px] shrink-0 flex-col items-stretch bg-brand px-2 py-3 md:flex lg:hidden">
        <div className="mb-3 flex justify-center">
          <Logo small />
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto">{nav.map((n) => link(n, 'rail'))}</nav>
        <InstallButton compact />
        <button onClick={store.logout} className="flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] text-gray-300 hover:bg-white/10">
          <LogOut className="h-5 w-5" /> Log out
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar for phone and tablet */}
        <header className="sticky top-0 z-30 flex items-center gap-3 bg-brand px-4 pb-3 pt-[max(.75rem,env(safe-area-inset-top))] text-white lg:hidden">
          <span className="md:hidden">
            <Logo small />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{current?.label ?? store.db.settings.businessName}</div>
            <div className="text-xs text-gray-300">
              {store.user?.name} · <span className="capitalize">{store.user?.role}</span>
            </div>
          </div>
          <SyncBadge dark />
          <InstallButton icon />
          <button onClick={() => setDrawer(true)} className="rounded-lg p-2 hover:bg-white/10 md:hidden" aria-label="Menu">
            <Menu className="h-6 w-6" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-3 pb-28 pt-4 sm:px-5 md:pb-8 lg:px-8 lg:pt-6">
          <Outlet />
        </main>
      </div>

      {/* Phone: bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {[nav[0], nav.find((n) => n.to === '/pending')!].map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `relative flex flex-col items-center gap-0.5 py-2 text-[11px] ${isActive ? 'text-accent' : 'text-gray-600'}`}>
            {n.icon}
            {n.to === '/' ? 'Home' : 'Pending'}
            {!!n.badge && <span className="absolute right-3 top-1 rounded-full bg-accent px-1.5 text-[10px] font-bold text-white">{n.badge}</span>}
          </NavLink>
        ))}
        <button onClick={() => navigate('/add-item')} className="-mt-5 flex flex-col items-center text-[11px] font-semibold text-accent" aria-label="Add item to case">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-white shadow-lg ring-4 ring-white">
            <PackagePlus className="h-6 w-6" />
          </span>
          Add item
        </button>
        <NavLink to="/receive" className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] ${isActive ? 'text-accent' : 'text-gray-600'}`}>
          <IndianRupee className="h-5 w-5" />
          Receive ₹
        </NavLink>
        <button onClick={() => setDrawer(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-gray-600">
          <ListChecks className="h-5 w-5" />
          Menu
        </button>
      </nav>

      {/* Phone: slide-in menu */}
      {drawer && (
        <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setDrawer(false)}>
          <div className="absolute right-0 top-0 flex h-full w-72 max-w-[85vw] flex-col bg-white p-3 pt-[max(.75rem,env(safe-area-inset-top))] shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center gap-3 px-1">
              <Logo small />
              <div className="flex-1 font-bold">{store.db.settings.businessName}</div>
              <button onClick={() => setDrawer(false)} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mb-2">
              <InstallButton onDone={() => setDrawer(false)} />
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto">{nav.map((n) => link(n, 'drawer'))}</nav>
            <button onClick={store.logout} className="flex items-center gap-3 rounded-xl px-3 py-2.5 pb-[max(.625rem,env(safe-area-inset-bottom))] text-sm font-medium text-red-600 hover:bg-red-50">
              <LogOut className="h-5 w-5" /> Log out ({store.user?.name})
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
