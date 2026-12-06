export interface ParsedBillEmail {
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
  const now = new Date()
  const currentYear = now.getFullYear()

  const datePatterns = [
    /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/,
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?\b/i,
    /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/,
  ]

  function parseDateFromSlice(slice: string): string | null {
    const isoMatch = slice.match(datePatterns[0])
    if (isoMatch) {
      return formatIso(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]))
    }

    const monthNameMatch = slice.match(datePatterns[1])
    if (monthNameMatch) {
      const m = MONTH_NAMES[monthNameMatch[1].toLowerCase()]
      const d = Number(monthNameMatch[2])
      const y = monthNameMatch[3] ? Number(monthNameMatch[3]) : currentYear
      return formatIso(y, m, d)
    }

    const slashMatch = slice.match(datePatterns[2])
    if (slashMatch) {
      const m = Number(slashMatch[1])
      const d = Number(slashMatch[2])
      let y = slashMatch[3] ? Number(slashMatch[3]) : currentYear
      if (y < 100) y += 2000
      return formatIso(y, m, d)
    }

    return null
  }

  // First check explicit due-date / pay-by phrases anywhere in email
  const phraseRegex = /(?:due\s*date|payment\s*due|pay\s*by|due\s*on|due\s*before|before)\s*[:-]?\s*([^\n.;]{3,36})/gi
  for (const match of text.matchAll(phraseRegex)) {
    const parsed = parseDateFromSlice(match[1])
    if (parsed) return parsed
  }

  // Fallback: any clear date in text
  return parseDateFromSlice(text)
}

function inferBillNameAndCategory(
  sender: string,
  subject: string,
  body: string
): { billName: string; category: string } {
  const combined = `${sender}\n${subject}\n${body}`.toLowerCase()

  // Extract explicit sender display name first (e.g. "Duke Energy <billing@duke-energy.com>")
  const displayMatch = sender.match(/^([^<@]+)<[^>]+>/)
  let cleanName = displayMatch ? displayMatch[1].replace(/["']/g, '').trim() : ''
  cleanName = cleanName.replace(/\b(billing|ebill|notifications?|noreply|no-reply|alerts?|statements?)\b/gi, '').trim()

  if (!cleanName && sender.includes('@')) {
    const domainPart = sender.split('@')[1]?.split('.')[0] ?? ''
    if (domainPart && domainPart.length > 2) {
      cleanName = domainPart.charAt(0).toUpperCase() + domainPart.slice(1)
    }
  }

  let category = 'Utility'
  if (/\b(electric|electricity|water|sewer|natural\s+gas|gas|power|energy|utility|utilities)\b/i.test(combined))
    category = 'Utility'
  else if (/\b(rent|lease|property|apartment|housing)\b/i.test(combined))
    category = 'Rent / Housing'
  else if (/\b(internet|fiber|verizon|t-mobile|at&t|att|comcast|xfinity|spectrum)\b/i.test(combined))
    category = 'Phone / Internet'
  else if (/\b(insurance|geico|state farm|progressive|allstate|auto)\b/i.test(combined))
    category = 'Auto / Insurance'
  else if (/\b(subscription|netflix|spotify|apple|icloud)\b/i.test(combined))
    category = 'Subscription'

  if (!cleanName) {
    if (/water|sewer/i.test(combined)) cleanName = 'Water Utility'
    else if (/electric|power|energy/i.test(combined)) cleanName = 'Electric Utility'
    else if (/gas/i.test(combined)) cleanName = 'Gas Utility'
    else if (/internet|wifi|fiber/i.test(combined)) cleanName = 'Internet'
    else if (subject.trim()) {
      cleanName = subject
        .replace(/^(re:|fwd?:)\s*/gi, '')
        .replace(/\b(statement|ready|available|bill|invoice|notification|reminder)\b/gi, '')
        .trim()
        .slice(0, 32)
    }
  }

  return {
    billName: cleanName || 'Utility Bill',
    category,
  }
}

export function parseBillEmail(input: {
  sender?: string
  subject?: string
  body: string
}): ParsedBillEmail {
  const sender = (input.sender ?? '').trim()
  const subject = (input.subject ?? '').trim()
  const body = (input.body ?? '').trim()
  const fullText = [subject, body].filter(Boolean).join('\n')

  // Extract total balance due carefully before generic dollar fallbacks
  const totalMatch =
    fullText.match(
      /(?:total\s*(?:balance|amount|bill|payment)\s*due|total\s*(?:balance|due|bill|payment)|current\s*(?:balance|bill|charges|amount)|statement\s*balance|account\s*balance|amount\s*(?:due|to\s*pay)|balance\s*due|new\s*(?:balance|bill)|your\s*bill\s*(?:of|is)|bill\s*(?:total|amount)|total\s*charges)\s*[*:-]*\s*\$?\s*([\d,]+(?:\.\d{1,2})?)/i
    ) ??
    fullText.match(/\$\s*([\d,]+(?:\.\d{2}))/)

  const pastDueMatch = fullText.match(
    /(?:past\s*due(?:\s*balance|\s*amount)?|overdue(?:\s*amount)?|previous\s*balance|prior\s*balance)\s*[:-]?\s*\$?\s*([\d,]+(?:\.\d{1,2})?)/i
  )

  const minDueMatch = fullText.match(
    /(?:minimum\s*(?:payment|amount)?\s*due|min(?:imum)?\s*due|minimum\s*payment|installment\s*(?:due|amount)|pay\s*at\s*least)\s*[:-]?\s*\$?\s*([\d,]+(?:\.\d{1,2})?)/i
  )

  const amount = parseDollar(totalMatch?.[1])
  const pastDueAmount = parseDollar(pastDueMatch?.[1])
  const minimumDue = parseDollar(minDueMatch?.[1])
  const dueDate = extractDueDate(fullText)

  // Check if pasted text includes a "From:" header line inside body
  const inlineFrom = body.match(/^from:\s*(.+)$/im)?.[1]?.trim() ?? ''
  const effectiveSender = sender || inlineFrom
  const inlineSubject = body.match(/^subject:\s*(.+)$/im)?.[1]?.trim() ?? ''
  const effectiveSubject = subject || inlineSubject

  const { billName, category } = inferBillNameAndCategory(effectiveSender, effectiveSubject, fullText)

  return {
    billName,
    category,
    sender: effectiveSender,
    amount,
    pastDueAmount,
    minimumDue,
    dueDate,
    snippet: fullText.replace(/\s+/g, ' ').slice(0, 180),
  }
}

export const SAMPLE_UTILITY_EMAIL = `From: Metro Electric & Water <billing@metro-utility.com>
Subject: Monthly Utility Statement Ready — Account Ending 4821

Your latest statement is ready.

Total Balance Due: $540.00
Past Due Balance: $220.00
Current Charges: $320.00
Minimum Payment Due: $150.00
Due Date: Dec 22, 2026

You can pay the minimum payment of $150.00 or any partial amount toward your running balance before Dec 22, 2026.`
