export type Role = 'admin' | 'manager'
export type PayMode = 'Cash' | 'UPI' | 'Other'
export type CaseStatus = 'open' | 'billed' | 'completed'

export interface User {
  id: string
  name: string
  role: Role
  pinHash: string
  mustChangePin?: boolean
  updatedAt: number
}

export interface Mechanic {
  id: string
  code: string
  name: string
  active: boolean
  /** Default Gagan Auto share of this mechanic's labour, in % */
  sharePercent?: number
  updatedAt: number
}

export interface LabourLine {
  id: string
  mechanicCode: string
  description: string
  amount: number
  /** Gagan Auto's share of this labour: a % or a fixed ₹ amount */
  shareType?: 'percent' | 'amount'
  shareValue?: number
  settled?: boolean
  settledAt?: number
  settledBy?: string
}

export interface Case {
  id: string
  caseNo: number
  createdAt: number
  createdBy: string
  ownerName: string
  whatsapp: string
  vehicleName: string
  vehicleNo: string
  /** Mechanic assigned at registration (code only is ever printed) */
  mechanicCode?: string
  photo?: string
  notes?: string
  status: CaseStatus
  labour: LabourLine[]
  discount: number
  billNo?: string
  billedAt?: number
  billedBy?: string
  completedAt?: number
  completedBy?: string
  // Summary columns, kept up to date so the Google Sheet is easy to read
  partsTotal?: number
  labourTotal?: number
  grandTotal?: number
  paid?: number
  due?: number
  updatedAt: number
}

export interface Item {
  id: string
  caseId: string
  name: string
  qty: number
  rate: number
  mechanicCode?: string
  addedBy: string
  addedAt: number
  deleted?: boolean
  updatedAt: number
}

export interface Payment {
  id: string
  caseId: string
  amount: number
  mode: PayMode
  kind: 'advance' | 'payment'
  note?: string
  receivedBy: string
  receivedAt: number
  status: 'approved' | 'pending' | 'rejected'
  approvedBy?: string
  approvedAt?: number
  updatedAt: number
}

export interface Settings {
  id: 'settings'
  businessName: string
  tagline: string
  address: string
  phone: string
  gstin: string
  logo?: string
  billFooter: string
  backupPath: string
  requireAdminPinForBill: boolean
  updatedAt: number
}

export interface DB {
  users: User[]
  mechanics: Mechanic[]
  cases: Case[]
  items: Item[]
  payments: Payment[]
  settings: Settings
}

export type Table = 'users' | 'mechanics' | 'cases' | 'items' | 'payments' | 'settings'

export interface Op {
  table: Table
  record: { id: string; updatedAt: number } & Record<string, unknown>
}

export interface CaseSummary {
  partsTotal: number
  labourTotal: number
  grandTotal: number
  paid: number
  advance: number
  pendingApproval: number
  due: number
}
