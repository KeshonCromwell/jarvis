import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { JarvisState } from '../types/jarvis'

const SUPABASE_CONFIG_KEY = 'jarvis_supabase_config_v1'
const TABLE_NAME = 'jarvis_states'

export interface StoredSupabaseConfig {
  url: string
  anonKey: string
}

let cachedKey = ''
let cachedClient: SupabaseClient | null = null

function cleanSupabaseUrl(rawUrl: string): string {
  return rawUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/rest\/v1$/i, '')
}

export function getEnvSupabaseConfig(): StoredSupabaseConfig | null {
  const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? ''
  const url = rawUrl ? cleanSupabaseUrl(rawUrl) : ''
  const anonKey =
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? ''
  if (url && anonKey) {
    return { url, anonKey }
  }
  return null
}

export function getSupabaseConfig(): (StoredSupabaseConfig & { fromEnv: boolean }) | null {
  const env = getEnvSupabaseConfig()
  if (env) return { ...env, fromEnv: true }

  try {
    const raw = window.localStorage.getItem(SUPABASE_CONFIG_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredSupabaseConfig>
    const url = parsed.url ? cleanSupabaseUrl(parsed.url) : ''
    const anonKey = parsed.anonKey?.trim() ?? ''
    if (!url || !anonKey) return null
    return { url, anonKey, fromEnv: false }
  } catch {
    return null
  }
}

export function saveSupabaseConfig(url: string, anonKey: string): boolean {
  const cleanUrl = cleanSupabaseUrl(url)
  const cleanKey = anonKey.trim()
  if (!cleanUrl.startsWith('http') || cleanKey.length < 16) {
    return false
  }
  try {
    window.localStorage.setItem(
      SUPABASE_CONFIG_KEY,
      JSON.stringify({ url: cleanUrl, anonKey: cleanKey })
    )
    cachedKey = ''
    cachedClient = null
    return true
  } catch {
    return false
  }
}

export function clearSupabaseConfig(): void {
  try {
    window.localStorage.removeItem(SUPABASE_CONFIG_KEY)
  } catch {
    // Ignore storage errors
  }
  cachedKey = ''
  cachedClient = null
}

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseConfig()
  if (!cfg) return null
  const key = `${cfg.url}|${cfg.anonKey}`
  if (cachedClient && cachedKey === key) {
    return cachedClient
  }
  cachedKey = key
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  })
  return cachedClient
}

export interface CloudStateRow {
  stateJson: Partial<JarvisState>
  updatedAt: string
}

export async function fetchCloudStateRow(
  client: SupabaseClient,
  userId: string
): Promise<{ row: CloudStateRow | null; error?: string }> {
  const { data, error } = await client
    .from(TABLE_NAME)
    .select('state_json, updated_at')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) {
    return { row: null, error: error.message }
  }
  if (!data || !data.state_json) {
    return { row: null }
  }
  return {
    row: {
      stateJson: data.state_json as Partial<JarvisState>,
      updatedAt: String(data.updated_at ?? new Date().toISOString()),
    },
  }
}

export async function upsertCloudStateRow(
  client: SupabaseClient,
  userId: string,
  state: JarvisState,
  updatedAtIso: string
): Promise<{ error?: string }> {
  // Exclude activeSection so navigating tabs on PC doesn't jump pages on phone
  const restState = { ...state }
  delete (restState as Partial<JarvisState>).activeSection

  const { error } = await client.from(TABLE_NAME).upsert(
    {
      user_id: userId,
      state_json: restState,
      updated_at: updatedAtIso,
    },
    { onConflict: 'user_id' }
  )

  if (error) {
    return { error: error.message }
  }
  return {}
}

export function subscribeToCloudState(
  client: SupabaseClient,
  userId: string,
  onRemoteUpdate: (row: CloudStateRow) => void
): () => void {
  const channel = client
    .channel(`jarvis-state-${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: TABLE_NAME,
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const nextRow = payload.new as
          | { state_json?: Partial<JarvisState>; updated_at?: string }
          | undefined
        if (nextRow?.state_json) {
          onRemoteUpdate({
            stateJson: nextRow.state_json,
            updatedAt: String(nextRow.updated_at ?? new Date().toISOString()),
          })
        }
      }
    )
    .subscribe()

  return () => {
    void client.removeChannel(channel)
  }
}

export interface BillInboxEvent {
  id: string
  sender: string
  subject: string
  billName: string
  category: string
  amount: number | null
  pastDueAmount: number | null
  minimumDue: number | null
  dueDate: string | null
  snippet: string
  status: 'pending' | 'applied' | 'dismissed'
  receivedAt: string
}

function generateRandomToken(): string {
  const bytes = new Uint8Array(18)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function ensureBillIngestToken(
  client: SupabaseClient,
  userId: string,
  rotate = false
): Promise<{ token: string | null; error?: string }> {
  if (!rotate) {
    const { data, error } = await client
      .from('bill_ingest_keys')
      .select('token')
      .eq('user_id', userId)
      .maybeSingle()

    if (error) {
      return { token: null, error: error.message }
    }
    if (data?.token) {
      return { token: String(data.token) }
    }
  }

  const nextToken = generateRandomToken()
  const { error: upsertErr } = await client.from('bill_ingest_keys').upsert(
    {
      user_id: userId,
      token: nextToken,
    },
    { onConflict: 'user_id' }
  )

  if (upsertErr) {
    return { token: null, error: upsertErr.message }
  }
  return { token: nextToken }
}

export async function fetchPendingBillEmails(
  client: SupabaseClient,
  userId: string
): Promise<{ events: BillInboxEvent[]; error?: string }> {
  const { data, error } = await client
    .from('bill_inbox_events')
    .select('id, sender, subject, bill_name, category, amount, past_due_amount, minimum_due, due_date, snippet, status, received_at')
    .eq('user_id', userId)
    .eq('status', 'pending')
    .order('received_at', { ascending: false })
    .limit(20)

  if (error) {
    return { events: [], error: error.message }
  }

  const events: BillInboxEvent[] = (data ?? []).map((row) => ({
    id: String(row.id),
    sender: String(row.sender ?? ''),
    subject: String(row.subject ?? ''),
    billName: String(row.bill_name ?? 'Utility Bill'),
    category: String(row.category ?? 'Utility'),
    amount: row.amount !== null && row.amount !== undefined ? Number(row.amount) : null,
    pastDueAmount:
      row.past_due_amount !== null && row.past_due_amount !== undefined
        ? Number(row.past_due_amount)
        : null,
    minimumDue:
      row.minimum_due !== null && row.minimum_due !== undefined ? Number(row.minimum_due) : null,
    dueDate: row.due_date ? String(row.due_date) : null,
    snippet: String(row.snippet ?? ''),
    status: (row.status as BillInboxEvent['status']) ?? 'pending',
    receivedAt: String(row.received_at ?? ''),
  }))

  return { events }
}

export async function fetchRecentBillEmails(
  client: SupabaseClient,
  userId: string,
  limit = 10
): Promise<{ events: BillInboxEvent[]; error?: string }> {
  const { data, error } = await client
    .from('bill_inbox_events')
    .select('id, sender, subject, bill_name, category, amount, past_due_amount, minimum_due, due_date, snippet, status, received_at')
    .eq('user_id', userId)
    .order('received_at', { ascending: false })
    .limit(limit)

  if (error) {
    return { events: [], error: error.message }
  }

  const events: BillInboxEvent[] = (data ?? []).map((row) => ({
    id: String(row.id),
    sender: String(row.sender ?? ''),
    subject: String(row.subject ?? ''),
    billName: String(row.bill_name ?? 'Utility Bill'),
    category: String(row.category ?? 'Utility'),
    amount: row.amount !== null && row.amount !== undefined ? Number(row.amount) : null,
    pastDueAmount:
      row.past_due_amount !== null && row.past_due_amount !== undefined
        ? Number(row.past_due_amount)
        : null,
    minimumDue:
      row.minimum_due !== null && row.minimum_due !== undefined ? Number(row.minimum_due) : null,
    dueDate: row.due_date ? String(row.due_date) : null,
    snippet: String(row.snippet ?? ''),
    status: (row.status as BillInboxEvent['status']) ?? 'pending',
    receivedAt: String(row.received_at ?? ''),
  }))

  return { events }
}

export async function markBillInboxEventStatus(
  client: SupabaseClient,
  eventId: string,
  status: 'applied' | 'dismissed'
): Promise<{ error?: string }> {
  const { error } = await client
    .from('bill_inbox_events')
    .update({ status })
    .eq('id', eventId)

  return error ? { error: error.message } : {}
}

export function subscribeToBillInboxEvents(
  client: SupabaseClient,
  userId: string,
  onNewEvent: () => void
): () => void {
  const channel = client
    .channel(`bill-inbox-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'bill_inbox_events',
        filter: `user_id=eq.${userId}`,
      },
      () => {
        onNewEvent()
      }
    )
    .subscribe()

  return () => {
    void client.removeChannel(channel)
  }
}
