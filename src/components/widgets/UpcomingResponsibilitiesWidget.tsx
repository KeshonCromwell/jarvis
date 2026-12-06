import { useRef, useState } from 'react'
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  Receipt,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react'
import ActionMenu from '../ActionMenu'
import { useJarvis } from '../../store/useJarvis'
import type { ResponsibilityItem } from '../../types/jarvis'
import {
  formatCurrencyExact,
  formatShortDueDate,
  formatTime12h,
  getBillAmountForMonth,
  getBillCycleStatus,
  getCurrentMonthKey,
} from '../../utils/bills'

function getLocalTodayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

interface UnifiedEntry {
  id: string
  source: 'responsibility' | 'bill'
  title: string
  type: ResponsibilityItem['type']
  dateLabel: string
  timeOrAmount: string
  completed: boolean
  linkedSystem: string
  sortKey: string
}

export default function UpcomingResponsibilitiesWidget() {
  const {
    state,
    markResponsibilityReviewed,
    addResponsibility,
    deleteResponsibility,
    deleteBill,
    setActiveSection,
  } = useJarvis()
  const [filter, setFilter] = useState<'all' | 'bill' | 'deadline' | 'event'>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [type, setType] = useState<ResponsibilityItem['type']>('bill')
  const [dateIso, setDateIso] = useState(() => getLocalTodayIso())
  const dateRef = useRef<HTMLInputElement>(null)
  const [timeInput, setTimeInput] = useState('')
  const [timeOrAmount, setTimeOrAmount] = useState('')
  const [isMajor, setIsMajor] = useState(false)

  const currentMonthKey = getCurrentMonthKey()
  const unifiedEntries: UnifiedEntry[] = [
    ...state.bills.map((bill) => {
      const cycle = getBillCycleStatus(bill)
      const amount = getBillAmountForMonth(bill, currentMonthKey)
      return {
        id: bill.id,
        source: 'bill' as const,
        title: bill.name,
        type: 'bill' as const,
        dateLabel:
          cycle.paid && cycle.nextDueLabel
            ? `${cycle.statusLabel} · Next ${cycle.nextDueLabel}`
            : cycle.statusLabel,
        timeOrAmount: formatCurrencyExact(amount),
        completed: cycle.paid,
        linkedSystem: `Finances · ${bill.frequency}${bill.isVariableAmount ? ' · Variable' : ''}`,
        sortKey: bill.dueDate || '9999-99-99',
      }
    }),
    ...state.responsibilities.map((item) => ({
      id: item.id,
      source: 'responsibility' as const,
      title: item.title,
      type: item.type,
      dateLabel: item.dateLabel,
      timeOrAmount: item.timeOrAmount,
      completed: item.status === 'reviewed',
      linkedSystem: item.linkedSystem,
      sortKey: `z-${item.dateLabel}`,
    })),
  ].sort((a, b) => a.sortKey.localeCompare(b.sortKey))

  const filtered = unifiedEntries.filter((item) => {
    if (filter === 'all') return true
    if (filter === 'event') return item.type === 'event' || item.type === 'appointment'
    return item.type === filter
  })

  function getIcon(kind: ResponsibilityItem['type']) {
    if (kind === 'bill') return Receipt
    if (kind === 'deadline') return Clock
    if (kind === 'appointment') return Stethoscope
    return CalendarClock
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const resolvedTime = timeInput ? formatTime12h(timeInput) : timeOrAmount.trim() || 'All day'
    addResponsibility({
      title: title.trim(),
      type,
      isoDate: dateIso || getLocalTodayIso(),
      dateLabel: formatShortDueDate(dateIso || getLocalTodayIso()),
      timeOrAmount: resolvedTime,
      isMajor,
      status: 'upcoming',
      linkedSystem: type === 'bill' ? 'Finances' : 'Calendar',
    })
    setTitle('')
    setTimeInput('')
    setTimeOrAmount('')
    setIsMajor(false)
    setModalOpen(false)
  }

  return (
    <article className="os-panel">
      <div className="os-panel-header">
        <div>
          <h2 className="os-panel-title">Upcoming Responsibilities</h2>
          <p className="os-panel-subtitle">Bills, deadlines, events & appointments</p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="os-btn os-btn-primary"
            onClick={() => setModalOpen(true)}
          >
            <Plus size={13} />
            Add
          </button>
          <button
            type="button"
            className="os-icon-btn"
            onClick={() => setActiveSection('calendar')}
            title="Open Calendar"
            aria-label="Open Calendar"
          >
            <ArrowUpRight size={15} />
          </button>
        </div>
      </div>

      {unifiedEntries.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '12px',
            gap: '8px',
          }}
        >
          <div className="pill-tabs">
            <button
              type="button"
              className={`pill-tab ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All ({unifiedEntries.length})
            </button>
            <button
              type="button"
              className={`pill-tab ${filter === 'bill' ? 'active' : ''}`}
              onClick={() => setFilter('bill')}
            >
              Bills
            </button>
            <button
              type="button"
              className={`pill-tab ${filter === 'deadline' ? 'active' : ''}`}
              onClick={() => setFilter('deadline')}
            >
              Deadlines
            </button>
            <button
              type="button"
              className={`pill-tab ${filter === 'event' ? 'active' : ''}`}
              onClick={() => setFilter('event')}
            >
              Events
            </button>
          </div>
        </div>
      )}

      {unifiedEntries.length === 0 ? (
        <div
          className="os-subcard"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            padding: '28px 18px',
            borderStyle: 'dashed',
            gap: '10px',
          }}
        >
          <div>
            <div style={{ fontSize: '13.5px', fontWeight: 500 }}>Nothing scheduled yet</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '3px' }}>
              Bills added in Finances and events added here appear automatically.
            </div>
          </div>
          <button type="button" className="os-btn" onClick={() => setModalOpen(true)}>
            <Plus size={13} />
            Add First Item
          </button>
        </div>
      ) : (
        <div className="resp-list">
          {filtered.map((item) => {
            const Icon = getIcon(item.type)
            return (
              <div
                key={`${item.source}-${item.id}`}
                className={`os-subcard resp-item ${item.completed ? 'reviewed' : ''}`}
              >
                <div className="resp-left">
                  {item.source === 'bill' ? (
                    <span className="os-icon-tile">
                      <Icon size={15} />
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="os-icon-tile"
                      onClick={() => markResponsibilityReviewed(item.id)}
                      title={item.completed ? 'Restore' : 'Mark as done'}
                      style={{
                        borderColor: item.completed ? 'rgba(74, 222, 128, 0.35)' : undefined,
                        color: item.completed ? 'var(--emerald)' : undefined,
                      }}
                    >
                      {item.completed ? <CheckCircle2 size={15} /> : <Icon size={15} />}
                    </button>
                  )}

                  <div style={{ minWidth: 0 }}>
                    <div className="resp-title">{item.title}</div>
                    <div className="resp-meta">
                      <span style={{ textTransform: 'capitalize' }}>{item.type}</span> ·{' '}
                      <span>{item.linkedSystem}</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div className="resp-right">
                    <div className="resp-amount tabular">{item.timeOrAmount}</div>
                    <div className="resp-date">{item.dateLabel}</div>
                  </div>
                  <ActionMenu
                    ariaLabel="Item actions"
                    items={
                      item.source === 'bill'
                        ? [
                            {
                              label: 'Delete bill',
                              icon: <Trash2 size={13} />,
                              danger: true,
                              onClick: () => deleteBill(item.id),
                            },
                          ]
                        : [
                            {
                              label: item.completed ? 'Restore active' : 'Mark done',
                              icon: <CheckCircle2 size={13} />,
                              onClick: () => markResponsibilityReviewed(item.id),
                            },
                            {
                              label: 'Delete item',
                              icon: <Trash2 size={13} />,
                              danger: true,
                              onClick: () => deleteResponsibility(item.id),
                            },
                          ]
                    }
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="os-panel-header" style={{ marginBottom: '14px' }}>
              <div>
                <h3 className="os-panel-title">Add Responsibility</h3>
                <p className="os-panel-subtitle">Syncs with Calendar</p>
              </div>
              <button
                type="button"
                className="os-icon-btn"
                onClick={() => setModalOpen(false)}
              >
                <X size={15} />
              </button>
            </div>

            <form className="form-stack" onSubmit={handleAdd}>
              <div className="field-group">
                <label htmlFor="resp-title">Title</label>
                <input
                  id="resp-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Car Insurance, Project Deadline"
                  required
                  autoFocus
                />
              </div>

              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="resp-type">Type</label>
                  <select
                    id="resp-type"
                    value={type}
                    onChange={(e) => setType(e.target.value as ResponsibilityItem['type'])}
                  >
                    <option value="bill">Bill</option>
                    <option value="deadline">Deadline</option>
                    <option value="event">Calendar Event</option>
                    <option value="appointment">Appointment</option>
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor="resp-date">Date</label>
                  <input
                    ref={dateRef}
                    id="resp-date"
                    type="date"
                    value={dateIso}
                    onChange={(e) => setDateIso(e.target.value)}
                    onClick={() => {
                      try {
                        dateRef.current?.showPicker?.()
                      } catch {
                        // Ignore
                      }
                    }}
                  />
                </div>
              </div>

              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="resp-time">Time (optional)</label>
                  <input
                    id="resp-time"
                    type="time"
                    value={timeInput}
                    onChange={(e) => setTimeInput(e.target.value)}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker?.()
                      } catch {
                        // Ignore
                      }
                    }}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="resp-amount">Or Note / Amount</label>
                  <input
                    id="resp-amount"
                    value={timeOrAmount}
                    onChange={(e) => setTimeOrAmount(e.target.value)}
                    placeholder="e.g., $150 or Room 2B"
                  />
                </div>
              </div>

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  fontSize: '12px',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={isMajor}
                  onChange={(e) => setIsMajor(e.target.checked)}
                  style={{ accentColor: 'var(--accent)' }}
                />
                Mark as Major Priority
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="os-btn os-btn-ghost"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="os-btn os-btn-primary">
                  Add Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </article>
  )
}
