import type { DB, Op } from './types'

export interface ServerMeta {
  ownerEmail?: string
  waConfigured?: boolean
  lastBackup?: string
  serverTime?: number
}

export interface PullResult {
  ok: true
  data: DB
  meta: ServerMeta
}

export interface Auth {
  userId: string
  pinHash: string
}

/**
 * Calls the Google Apps Script web app. Requests are sent as text/plain so the
 * browser does not need a CORS preflight, which Apps Script cannot answer.
 */
export async function callBackend<T = unknown>(url: string, action: string, auth: Auth | null, payload: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, auth, ...payload }),
  })
  if (!res.ok) throw new Error(`Server error ${res.status}`)
  const json = await res.json()
  if (!json.ok) throw new Error(json.error || 'Request failed')
  return json as T
}

export const pull = (url: string, auth: Auth) => callBackend<PullResult>(url, 'pull', auth)
export const push = (url: string, auth: Auth, ops: Op[]) => callBackend<PullResult>(url, 'push', auth, { ops })
