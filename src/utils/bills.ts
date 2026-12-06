import type { BillItem, ResponsibilityItem } from '../types/jarvis'

export function getCurrentMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function getCurrentMonthShort(date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short' }).format(date)
}

export function getBillAmountForMonth(
  bill: BillItem,
  monthKey = getCurrentMonthKey()
): number {
  const override = bill.monthlyAmounts?.[monthKey]
  if (typeof override === 'number' && !Number.isNaN(override)) {
    return Math.max(0, override)
  }
  return Math.max(0, bill.amount)
}

export function isBillPaidForMonth(
  bill: BillItem,
  monthKey = getCurrentMonthKey()
): boolean {
  const isRecurring = bill.isRecurring ?? bill.frequency !== 'One-Time'
  if (bill.paidMonths && monthKey in bill.paidMonths) {
    return Boolean(bill.paidMonths[monthKey])
  }
  if (!isRecurring) {
    return bill.paidThisCycle
  }
  if (bill.autopay) {
    const nowKey = getCurrentMonthKey()
    const startKey = bill.dueDate ? bill.dueDate.slice(0, 7) : nowKey
    if (monthKey >= startKey && monthKey <= nowKey) {
      return true
    }
  }
  return false
}

export function getBillPaidAmountForMonth(
  bill: BillItem,
  monthKey = getCurrentMonthKey()
): number {
  const total = getBillAmountForMonth(bill, monthKey)
  if (isBillPaidForMonth(bill, monthKey)) {
    return total
  }
  const logged = bill.paidAmounts?.[monthKey]
  if (typeof logged === 'number' && !Number.isNaN(logged) && logged > 0) {
    return Math.min(total, logged)
  }
  return 0
}

export function getBillRemainingForMonth(
  bill: BillItem,
  monthKey = getCurrentMonthKey()
): number {
  const total = getBillAmountForMonth(bill, monthKey)
  const paid = getBillPaidAmountForMonth(bill, monthKey)
  return Math.max(0, Math.round((total - paid) * 100) / 100)
}

function parseIsoParts(isoDate: string): [number, number, number] | null {
  if (!isoDate) return null
  const parts = isoDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null
  return [parts[0], parts[1], parts[2]]
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function formatMonthDay(d: Date): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit' }).format(d)
}

export function getEffectiveCycleDate(bill: BillItem, now = new Date()): Date | null {
  const parsed = parseIsoParts(bill.dueDate)
  if (!parsed) return null
  const [bYear, bMonth, bDay] = parsed
  const today = startOfLocalDay(now)

  if (bill.frequency === 'Monthly') {
    const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
    return new Date(today.getFullYear(), today.getMonth(), Math.min(bDay, daysInMonth))
  }

  if (bill.frequency === 'Yearly') {
    const targetYear = today.getFullYear()
    const daysInMonth = new Date(targetYear, bMonth, 0).getDate()
    return new Date(targetYear, bMonth - 1, Math.min(bDay, daysInMonth))
  }

  if (bill.frequency === 'Weekly') {
    const start = new Date(bYear, bMonth - 1, bDay)
    const diffDays = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
    if (diffDays <= 0) return start
    const weeksPassed = Math.floor(diffDays / 7)
    const candidate = new Date(start)
    candidate.setDate(start.getDate() + weeksPassed * 7)
    if (candidate < today) {
      candidate.setDate(candidate.getDate() + 7)
    }
    return candidate
  }

  return new Date(bYear, bMonth - 1, bDay)
}

export function getNextCycleDate(bill: BillItem, currentCycleDate: Date): Date | null {
  const parsed = parseIsoParts(bill.dueDate)
  if (!parsed) return null
  const [, bMonth, bDay] = parsed

  if (bill.frequency === 'Monthly') {
    const nextMonthIdx = currentCycleDate.getMonth() + 1
    const nextYear = currentCycleDate.getFullYear() + Math.floor(nextMonthIdx / 12)
    const normalizedMonth = nextMonthIdx % 12
    const daysInNext = new Date(nextYear, normalizedMonth + 1, 0).getDate()
    return new Date(nextYear, normalizedMonth, Math.min(bDay, daysInNext))
  }

  if (bill.frequency === 'Weekly') {
    const next = new Date(currentCycleDate)
    next.setDate(currentCycleDate.getDate() + 7)
    return next
  }

  if (bill.frequency === 'Yearly') {
    const nextYear = currentCycleDate.getFullYear() + 1
    const daysInMonth = new Date(nextYear, bMonth, 0).getDate()
    return new Date(nextYear, bMonth - 1, Math.min(bDay, daysInMonth))
  }

  return null
}

export function getEffectiveCycleDueDateLabel(
  bill: BillItem,
  now = new Date()
): string {
  const cycleDate = getEffectiveCycleDate(bill, now)
  if (!cycleDate) return bill.dueDate ? formatShortDueDate(bill.dueDate) : 'No date'
  return formatMonthDay(cycleDate)
}

export interface BillCycleStatus {
  monthKey: string
  paid: boolean
  paidAmount: number
  remainingAmount: number
  pastDueAmount: number
  minimumDue: number
  currentDueLabel: string
  nextDueLabel: string | null
  statusLabel: string
  statusTone: 'paid' | 'due-soon' | 'overdue' | 'neutral'
}

export function getBillCycleStatus(bill: BillItem, now = new Date()): BillCycleStatus {
  const monthKey = getCurrentMonthKey(now)
  const totalAmount = getBillAmountForMonth(bill, monthKey)
  const paid = isBillPaidForMonth(bill, monthKey)
  const paidAmount = getBillPaidAmountForMonth(bill, monthKey)
  const remainingAmount = getBillRemainingForMonth(bill, monthKey)
  const pastDueAmount = Math.max(0, bill.pastDueAmount ?? 0)
  const minimumDue = Math.max(0, bill.minimumDue ?? 0)
  const isRecurring = bill.isRecurring ?? bill.frequency !== 'One-Time'
  const currentDate = getEffectiveCycleDate(bill, now)
  const currentDueLabel = currentDate ? formatMonthDay(currentDate) : 'No date'

  let nextDueLabel: string | null = null
  if (isRecurring && currentDate) {
    const nextDate = getNextCycleDate(bill, currentDate)
    if (nextDate) {
      nextDueLabel = formatMonthDay(nextDate)
    }
  }

  if (paid || (totalAmount > 0 && remainingAmount === 0)) {
    return {
      monthKey,
      paid: true,
      paidAmount: totalAmount,
      remainingAmount: 0,
      pastDueAmount: 0,
      minimumDue: 0,
      currentDueLabel,
      nextDueLabel,
      statusLabel: bill.autopay ? 'Autopay · Paid' : `Paid · ${getCurrentMonthShort(now)}`,
      statusTone: 'paid',
    }
  }

  if (paidAmount > 0 && remainingAmount > 0) {
    return {
      monthKey,
      paid: false,
      paidAmount,
      remainingAmount,
      pastDueAmount,
      minimumDue,
      currentDueLabel,
      nextDueLabel,
      statusLabel: `Partial · ${formatCurrencyExact(remainingAmount)} left`,
      statusTone: 'due-soon',
    }
  }

  if (!currentDate) {
    return {
      monthKey,
      paid: false,
      paidAmount,
      remainingAmount,
      pastDueAmount,
      minimumDue,
      currentDueLabel,
      nextDueLabel,
      statusLabel: 'Upcoming',
      statusTone: 'neutral',
    }
  }

  const today = startOfLocalDay(now)
  const diffDays = Math.round((currentDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))

  if (diffDays < 0) {
    return {
      monthKey,
      paid: false,
      paidAmount,
      remainingAmount,
      pastDueAmount,
      minimumDue,
      currentDueLabel,
      nextDueLabel,
      statusLabel: `Past due ${Math.abs(diffDays)}d`,
      statusTone: 'overdue',
    }
  }
  if (diffDays === 0) {
    return {
      monthKey,
      paid: false,
      paidAmount,
      remainingAmount,
      pastDueAmount,
      minimumDue,
      currentDueLabel,
      nextDueLabel,
      statusLabel: 'Due Today',
      statusTone: 'due-soon',
    }
  }
  if (diffDays <= 5) {
    return {
      monthKey,
      paid: false,
      paidAmount,
      remainingAmount,
      pastDueAmount,
      minimumDue,
      currentDueLabel,
      nextDueLabel,
      statusLabel: `Due in ${diffDays}d`,
      statusTone: 'due-soon',
    }
  }

  return {
    monthKey,
    paid: false,
    paidAmount,
    remainingAmount,
    pastDueAmount,
    minimumDue,
    currentDueLabel,
    nextDueLabel,
    statusLabel: 'Upcoming',
    statusTone: 'neutral',
  }
}

export function formatShortDueDate(isoDate: string): string {
  if (!isoDate) return 'No date'
  const parts = isoDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate
  const [year, month, day] = parts
  const d = new Date(year, month - 1, day)
  return formatMonthDay(d)
}

export function formatTime12h(time24: string): string {
  if (!time24) return ''
  const parts = time24.split(':').map(Number)
  if (parts.length < 2 || parts.some(Number.isNaN)) return time24
  const [hours24, minutes] = parts
  const period = hours24 >= 12 ? 'PM' : 'AM'
  const hours12 = hours24 % 12 || 12
  return `${hours12}:${String(minutes).padStart(2, '0')} ${period}`
}

export function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function doesBillOccurOnCalendarDay(
  bill: BillItem,
  year: number,
  monthIndex: number,
  day: number
): boolean {
  if (!bill.dueDate) return false
  const parts = bill.dueDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return false
  const [bYear, bMonth, bDay] = parts

  if (bill.frequency === 'Monthly') {
    const daysInCurrentMonth = new Date(year, monthIndex + 1, 0).getDate()
    const effectiveDay = Math.min(bDay, daysInCurrentMonth)
    return day === effectiveDay
  }

  if (bill.frequency === 'Yearly') {
    const daysInCurrentMonth = new Date(year, monthIndex + 1, 0).getDate()
    return bMonth - 1 === monthIndex && day === Math.min(bDay, daysInCurrentMonth)
  }

  if (bill.frequency === 'Weekly') {
    const start = new Date(bYear, bMonth - 1, bDay)
    const target = new Date(year, monthIndex, day)
    const diffDays = Math.round((target.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
    return diffDays >= 0 && diffDays % 7 === 0
  }

  return bYear === year && bMonth - 1 === monthIndex && bDay === day
}

export function doesResponsibilityOccurOnCalendarDay(
  item: ResponsibilityItem,
  year: number,
  monthIndex: number,
  day: number
): boolean {
  if (item.isoDate) {
    return item.isoDate === toIsoDate(year, monthIndex, day)
  }
  const monthShort = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(
    new Date(year, monthIndex, day)
  )
  return (
    item.dateLabel.toLowerCase().includes(monthShort.toLowerCase()) &&
    item.dateLabel.endsWith(String(day).padStart(2, '0'))
  )
}

export function formatCurrencyExact(val: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val)
}
