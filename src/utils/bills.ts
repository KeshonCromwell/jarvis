import type { BillItem, ResponsibilityItem } from '../types/jarvis'

export function getCurrentMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function getCurrentMonthShort(date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short' }).format(date)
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

export function getEffectiveCycleDueDateLabel(
  bill: BillItem,
  now = new Date()
): string {
  if (!bill.dueDate) return 'No date'
  const parts = bill.dueDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return bill.dueDate

  if (bill.frequency === 'Monthly') {
    const [, , bDay] = parts
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
    const d = new Date(now.getFullYear(), now.getMonth(), Math.min(bDay, daysInMonth))
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit' }).format(d)
  }

  return formatShortDueDate(bill.dueDate)
}

export function formatShortDueDate(isoDate: string): string {
  if (!isoDate) return 'No date'
  const parts = isoDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate
  const [year, month, day] = parts
  const d = new Date(year, month - 1, day)
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit' }).format(d)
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
    return bMonth - 1 === monthIndex && bDay === day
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
