// Self-contained Vercel Serverless Function (no relative imports into src/ under ESM)

interface ParsedBill {
  billName: string
  category: string
  sender: string
  amount: number | null
  pastDueAmount: number | null
  minimumDue: number | null
  dueDate: string | null
  snippet: string
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
}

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
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&#36;|&#x24;|&dollar;/gi, '$')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&ndash;|&mdash;/gi, '-')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/\s+/g, ' ')
    .trim()
}

function parseDollar(raw?: string): number | null {
  if (!raw) return null
  const num = Number(raw.replace(/,/g, ''))
  if (Number.isNaN(num) || num < 0) return null
  return Math.round(num * 100) / 100
}

function formatIso(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function extractDueDate(text: string): string | null {
  const currentYear = new Date().getFullYear()

  function parseDateFromSlice(slice: string): string | null {
    const isoMatch = slice.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/)
    if (isoMatch) {
      return formatIso(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]))
    }
    const monthNameMatch = slice.match(
      /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?\b/i
    )
    if (monthNameMatch) {
      const m = MONTH_NAMES[monthNameMatch[1].toLowerCase()]
      const d = Number(monthNameMatch[2])
      const y = monthNameMatch[3] ? Number(monthNameMatch[3]) : currentYear
      return formatIso(y, m, d)
    }
    const slashMatch = slice.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/)
    if (slashMatch) {
      const m = Number(slashMatch[1])
      const d = Number(slashMatch[2])
      let y = slashMatch[3] ? Number(slashMatch[3]) : currentYear
      if (y < 100) y += 2000
      return formatIso(y, m, d)
    }
    return null
  }

  const phraseRegex =
    /(?:due\s*date|payment\s*due|pay\s*by|due\s*on|due\s*before|before)\s*[:-]?\s*([^\n.;]{3,36})/gi
  for (const match of text.matchAll(phraseRegex)) {
    const parsed = parseDateFromSlice(match[1])
    if (parsed) return parsed
  }

  return parseDateFromSlice(text)
}

function parseIncomingBillEmail(sender: string, subject: string, body: string): ParsedBill {
  const fullText = [subject, body].filter(Boolean).join('\n')
  const lower = `${sender}\n${fullText}`.toLowerCase()

  const totalMatch =
    fullText.match(
      /(?:total\s*(?:balance|amount|bill|payment)\s*due|total\s*(?:balance|due|bill|payment)|current\s*(?:balance|bill|charges|amount)|statement\s*balance|account\s*balance|amount\s*(?:due|to\s*pay)|balance\s*due|new\s*(?:balance|bill)|your\s*bill\s*(?:of|is)|bill\s*(?:total|amount)|total\s*charges)\s*[*:-]*\s*\$?\s*([\d,]+(?:\.\d{1,2})?)/i
    ) ?? fullText.match(/\$\s*([\d,]+(?:\.\d{2}))/)

  const pastDueMatch = fullText.match(
    /(?:past\s*due(?:\s*balance|\s*amount)?|overdue(?:\s*amount)?|previous\s*balance|prior\s*balance)\s*[:-]?\s*\$?\s*([\d,]+(?:\.\d{1,2})?)/i
  )

  const minDueMatch = fullText.match(
    /(?:minimum\s*(?:payment|amount)?\s*due|min(?:imum)?\s*due|minimum\s*payment|installment\s*(?:due|amount)|pay\s*at\s*least)\s*[:-]?\s*\$?\s*([\d,]+(?:\.\d{1,2})?)/i
  )

  const displayMatch = sender.match(/^([^<@]+)<[^>]+>/)
  let billName = displayMatch ? displayMatch[1].replace(/["']/g, '').trim() : ''
  billName = billName
    .replace(/\b(billing|ebill|notifications?|noreply|no-reply|alerts?|statements?)\b/gi, '')
    .trim()

  if (!billName && sender.includes('@')) {
    const dom = sender.split('@')[1]?.split('.')[0] ?? ''
    if (dom.length > 2) billName = dom.charAt(0).toUpperCase() + dom.slice(1)
  }
  if (!billName) {
    if (/\b(water|sewer)\b/i.test(lower)) billName = 'Water Utility'
    else if (/\b(electric|power|energy)\b/i.test(lower)) billName = 'Electric Utility'
    else if (/\bgas\b/i.test(lower)) billName = 'Gas Utility'
    else billName = subject.slice(0, 32).trim() || 'Utility Bill'
  }

  let category = 'Utility'
  if (/\b(electric|electricity|water|sewer|natural\s+gas|gas|power|energy|utility|utilities)\b/i.test(lower))
    category = 'Utility'
  else if (/\b(rent|lease|property|apartment|housing)\b/i.test(lower)) category = 'Rent / Housing'
  else if (/\b(internet|fiber|verizon|t-mobile|at&t|att|comcast|xfinity|spectrum)\b/i.test(lower))
    category = 'Phone / Internet'
  else if (/\b(insurance|geico|state farm|progressive|allstate|auto)\b/i.test(lower))
    category = 'Auto / Insurance'
  else if (/\b(subscription|netflix|spotify|apple|icloud)\b/i.test(lower)) category = 'Subscription'

  return {
    billName,
    category,
    sender: sender.trim(),
    amount: parseDollar(totalMatch?.[1]),
    pastDueAmount: parseDollar(pastDueMatch?.[1]),
    minimumDue: parseDollar(minDueMatch?.[1]),
    dueDate: extractDueDate(fullText),
    snippet: fullText.replace(/\s+/g, ' ').slice(0, 180),
  }
}

export async function GET(): Promise<Response> {
  return Response.json({ ok: true, service: 'jarvis-inbound-bill' })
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
    const plainBody = String(payload.body ?? payload.text ?? payload.plain ?? payload.TextBody ?? '')
    const htmlBody = payload.html || payload.HtmlBody ? stripHtml(String(payload.html ?? payload.HtmlBody)) : ''

    if (!subject && !plainBody && !htmlBody) {
      return Response.json({ ok: false, error: 'Empty email payload' }, { status: 400 })
    }

    let parsed = parseIncomingBillEmail(sender, subject, plainBody)
    if (
      parsed.amount === null &&
      parsed.pastDueAmount === null &&
      parsed.minimumDue === null &&
      htmlBody
    ) {
      parsed = parseIncomingBillEmail(sender, subject, [plainBody, htmlBody].filter(Boolean).join('\n'))
    }

    // Skip pure outage/storm/newsletter alerts that have zero dollar figures,
    // while still delivering billing/statement notices (even if the amount is behind a portal login or PDF)
    const combinedLower = `${subject}\n${plainBody}\n${htmlBody}`.toLowerCase()
    const isNonBillAlert =
      /\b(storm|outage|power\s*(?:is\s*)?out|restor(?:ed|ation)|weather\s*alert|planned\s*(?:work|maintenance)|survey|newsletter)\b/i.test(
        combinedLower
      ) && !/\b(bill\s*(?:is\s*)?ready|statement\s*(?:is\s*)?(?:ready|available)|ebill|amount\s*due|payment\s*due)\b/i.test(combinedLower)

    if (
      parsed.amount === null &&
      parsed.pastDueAmount === null &&
      parsed.minimumDue === null &&
      isNonBillAlert
    ) {
      return Response.json({
        ok: true,
        skipped: true,
        reason: 'Non-bill storm/outage notice skipped',
      })
    }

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

    const rpcData = (await rpcRes.json().catch(() => ({}))) as {
      ok?: boolean
      error?: string
      id?: string
    }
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
