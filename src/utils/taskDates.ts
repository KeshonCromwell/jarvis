export interface QuarterWeekInfo {
  index: number
  weekStartIso: string
  weekEndIso: string
  code: string
  rangeLabel: string
  quarterKey: string
}

export interface DaySlotInfo {
  iso: string
  dayShort: string
  dayNum: number
  monthShort: string
  fullLabel: string
}

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function toLocalIso(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getTodayIso(): string {
  return toLocalIso(new Date())
}

export function parseLocalIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDaysIso(iso: string, delta: number): string {
  const d = parseLocalIso(iso)
  d.setDate(d.getDate() + delta)
  return toLocalIso(d)
}

/** Monday-start week ISO string ('YYYY-MM-DD') */
export function getWeekStartIso(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? parseLocalIso(isoOrDate) : new Date(isoOrDate.getTime())
  const day = d.getDay()
  const diffToMonday = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diffToMonday)
  return toLocalIso(d)
}

export function getQuarterKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? parseLocalIso(isoOrDate) : isoOrDate
  const q = Math.floor(d.getMonth() / 3) + 1
  return `${d.getFullYear()}-Q${q}`
}

/** Quarter key owning a Monday-start week (Thursday determines quarter, avoiding overlap/gaps). */
export function getWeekQuarterKey(weekStartIso: string): string {
  return getQuarterKey(addDaysIso(weekStartIso, 3))
}

export function parseQuarterKey(qKey: string): { year: number; quarter: 1 | 2 | 3 | 4 } {
  const match = /^(\d{4})-Q([1-4])$/.exec(qKey)
  if (!match) {
    const now = new Date()
    return { year: now.getFullYear(), quarter: (Math.floor(now.getMonth() / 3) + 1) as 1 | 2 | 3 | 4 }
  }
  return {
    year: Number(match[1]),
    quarter: Number(match[2]) as 1 | 2 | 3 | 4,
  }
}

export function shiftQuarterKey(qKey: string, delta: number): string {
  const { year, quarter } = parseQuarterKey(qKey)
  const totalQuarters = year * 4 + (quarter - 1) + delta
  const nextYear = Math.floor(totalQuarters / 4)
  const nextQuarter = (totalQuarters % 4 + 4) % 4 + 1
  return `${nextYear}-Q${nextQuarter}`
}

export function getQuarterBounds(qKey: string): {
  startIso: string
  endIso: string
  label: string
  monthsLabel: string
} {
  const { year, quarter } = parseQuarterKey(qKey)
  const startMonthIdx = (quarter - 1) * 3
  const endMonthIdx = startMonthIdx + 2
  const startDate = new Date(year, startMonthIdx, 1)
  const endDate = new Date(year, endMonthIdx + 1, 0)
  return {
    startIso: toLocalIso(startDate),
    endIso: toLocalIso(endDate),
    label: `Q${quarter} ${year}`,
    monthsLabel: `${SHORT_MONTHS[startMonthIdx]} – ${SHORT_MONTHS[endMonthIdx]} ${year}`,
  }
}

export function formatShortRange(startIso: string, endIso: string): string {
  const s = parseLocalIso(startIso)
  const e = parseLocalIso(endIso)
  if (s.getMonth() === e.getMonth()) {
    return `${SHORT_MONTHS[s.getMonth()]} ${s.getDate()}–${e.getDate()}`
  }
  return `${SHORT_MONTHS[s.getMonth()]} ${s.getDate()} – ${SHORT_MONTHS[e.getMonth()]} ${e.getDate()}`
}

export function getQuarterWeeks(qKey: string): QuarterWeekInfo[] {
  const { startIso, endIso } = getQuarterBounds(qKey)
  let cursor = getWeekStartIso(addDaysIso(startIso, -7))
  const limitIso = addDaysIso(endIso, 7)
  const weeks: QuarterWeekInfo[] = []
  let idx = 1

  while (cursor <= limitIso) {
    if (getWeekQuarterKey(cursor) === qKey) {
      const weekEndIso = addDaysIso(cursor, 6)
      weeks.push({
        index: idx,
        weekStartIso: cursor,
        weekEndIso,
        code: `W${idx}`,
        rangeLabel: formatShortRange(cursor, weekEndIso),
        quarterKey: qKey,
      })
      idx += 1
    }
    cursor = addDaysIso(cursor, 7)
  }

  return weeks
}

export function getDaysInWeek(weekStartIso: string): DaySlotInfo[] {
  return Array.from({ length: 7 }, (_, i) => {
    const iso = addDaysIso(weekStartIso, i)
    const d = parseLocalIso(iso)
    const dayShort = SHORT_DAYS[d.getDay()]
    const monthShort = SHORT_MONTHS[d.getMonth()]
    const dayNum = d.getDate()
    return {
      iso,
      dayShort,
      dayNum,
      monthShort,
      fullLabel: `${dayShort}, ${monthShort} ${dayNum}`,
    }
  })
}

export function formatDayHeading(iso: string, todayIso: string): { primary: string; badge?: string } {
  const d = parseLocalIso(iso)
  const dayShort = SHORT_DAYS[d.getDay()]
  const monthShort = SHORT_MONTHS[d.getMonth()]
  const base = `${dayShort}, ${monthShort} ${d.getDate()}`
  const yesterdayIso = addDaysIso(todayIso, -1)
  const tomorrowIso = addDaysIso(todayIso, 1)

  if (iso === todayIso) return { primary: base, badge: 'Today' }
  if (iso === tomorrowIso) return { primary: base, badge: 'Tomorrow' }
  if (iso === yesterdayIso) return { primary: base, badge: 'Yesterday' }
  return { primary: base }
}
