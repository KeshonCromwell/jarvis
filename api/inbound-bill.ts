import { parseBillEmail } from '../src/utils/billEmailParser'

function cleanSupabaseUrl(raw: string): string {
  return raw
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/rest\/v1$/i, '')
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

export async function POST(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url)
    const token =
      url.searchParams.get('token')?.trim() ??
      request.headers.get('x-jarvis-token')?.trim() ??
      ''

    if (!token) {
      return Response.json({ ok: false, error: 'Missing token query parameter' }, { status: 400 })
    }

    const supabaseUrlRaw = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL ?? ''
    const supabaseAnon =
      process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY ?? ''

    const supabaseUrl = cleanSupabaseUrl(supabaseUrlRaw)
    if (!supabaseUrl || !supabaseAnon) {
      return Response.json(
        { ok: false, error: 'Supabase environment variables are not configured' },
        { status: 500 }
      )
    }

    const payload = (await request.json().catch(() => ({}))) as Record<string, unknown>

    // Normalize Google Apps Script, CloudMailin, Postmark Inbound, or direct JSON payloads
    const headers = (payload.headers ?? {}) as Record<string, unknown>
    const fromFull = (payload.FromFull ?? {}) as Record<string, unknown>
    const sender = String(
      payload.sender ??
        payload.from ??
        payload.From ??
        fromFull.Email ??
        headers.from ??
        headers.From ??
        ''
    )
    const subject = String(
      payload.subject ?? payload.Subject ?? headers.subject ?? headers.Subject ?? ''
    )
    const rawBody = String(
      payload.body ??
        payload.text ??
        payload.plain ??
        payload.TextBody ??
        (payload.html || payload.HtmlBody ? stripHtml(String(payload.html ?? payload.HtmlBody)) : '')
    )

    if (!subject && !rawBody) {
      return Response.json({ ok: false, error: 'Empty email payload' }, { status: 400 })
    }

    const parsed = parseBillEmail({ sender, subject, body: rawBody })

    const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/ingest_bill_email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnon,
        Authorization: `Bearer ${supabaseAnon}`,
      },
      body: JSON.stringify({
        p_token: token,
        p_sender: parsed.sender,
        p_subject: subject,
        p_bill_name: parsed.billName,
        p_category: parsed.category,
        p_amount: parsed.amount,
        p_past_due_amount: parsed.pastDueAmount,
        p_minimum_due: parsed.minimumDue,
        p_due_date: parsed.dueDate,
        p_snippet: parsed.snippet,
      }),
    })

    const rpcData = (await rpcRes.json().catch(() => ({}))) as { ok?: boolean; error?: string; id?: string }
    if (!rpcRes.ok || !rpcData.ok) {
      return Response.json(
        { ok: false, error: rpcData.error || `Supabase error (${rpcRes.status})` },
        { status: rpcRes.ok ? 401 : rpcRes.status }
      )
    }

    return Response.json({
      ok: true,
      id: rpcData.id,
      parsed,
    })
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : 'Unexpected server error' },
      { status: 500 }
    )
  }
}
