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
