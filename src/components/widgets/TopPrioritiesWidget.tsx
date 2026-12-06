import { useState } from 'react'
import { ArrowUpRight, Check, Plus, Star, Trash2 } from 'lucide-react'
import ActionMenu from '../ActionMenu'
import { useJarvis } from '../../store/useJarvis'
import type { PriorityItem } from '../../types/jarvis'
import { addDaysIso, getTodayIso, getWeekStartIso } from '../../utils/taskDates'

export default function TopPrioritiesWidget() {
  const { state, togglePriority, addPriority, deletePriority, setActiveSection } = useJarvis()
  const [tab, setTab] = useState<'today' | 'tomorrow' | 'weekly'>('today')
  const [newTitle, setNewTitle] = useState('')
  const [newDomain, setNewDomain] = useState<PriorityItem['domain']>('Project')

  const todayIso = getTodayIso()
  const tomorrowIso = addDaysIso(todayIso, 1)
  const currentWeekStart = getWeekStartIso(todayIso)
  const targetDayIso = tab === 'tomorrow' ? tomorrowIso : todayIso

  const majorDaily = state.priorities.filter(
    (p) =>
      p.scope === 'daily' &&
      p.isMajor &&
      (p.dateIso === targetDayIso || (!p.dateIso && tab === 'today'))
  )
  const ordinaryDaily = state.priorities.filter(
    (p) =>
      p.scope === 'daily' &&
      !p.isMajor &&
      (p.dateIso === targetDayIso || (!p.dateIso && tab === 'today'))
  )
  const weeklyItems = state.priorities.filter(
    (p) =>
      p.scope === 'weekly' &&
      (!p.weekStartIso || p.weekStartIso === currentWeekStart)
  )
  const majorWeekly = weeklyItems.filter((p) => p.isMajor)

  const majorCompletedCount = majorDaily.filter((p) => p.completed).length

  function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!newTitle.trim()) return
    const scope = tab === 'weekly' ? 'weekly' : 'daily'
    const shouldBeMajor =
      scope === 'daily' ? majorDaily.length < 3 : majorWeekly.length < 3
    addPriority(
      newTitle,
      newDomain,
      scope,
      shouldBeMajor,
      scope === 'daily' ? targetDayIso : undefined,
      scope === 'weekly' ? { weekStartIso: currentWeekStart } : undefined
    )
    setNewTitle('')
  }

  return (
    <article className="os-panel">
      <div className="os-panel-header">
        <div>
          <h2 className="os-panel-title">Top Priorities</h2>
          <p className="os-panel-subtitle">
            {tab === 'tomorrow'
              ? `${majorDaily.length} / 3 planned for tomorrow`
              : tab === 'weekly'
                ? `${majorWeekly.filter((w) => w.completed).length} / ${majorWeekly.length || 3} weekly targets done`
                : majorDaily.length > 0
                  ? `${majorCompletedCount} of ${majorDaily.length} daily priorities complete`
                  : 'Set your 3 primary priorities for today'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          <div className="pill-tabs" style={{ gap: '3px', flexWrap: 'nowrap' }}>
            <button
              type="button"
              className={`pill-tab ${tab === 'today' ? 'active' : ''}`}
              onClick={() => setTab('today')}
            >
              Today
            </button>
            <button
              type="button"
              className={`pill-tab ${tab === 'tomorrow' ? 'active' : ''}`}
              onClick={() => setTab('tomorrow')}
            >
              Tomorrow
            </button>
            <button
              type="button"
              className={`pill-tab ${tab === 'weekly' ? 'active' : ''}`}
              onClick={() => setTab('weekly')}
            >
              Weekly
            </button>
          </div>
          <button
            type="button"
            className="os-icon-btn"
            onClick={() => setActiveSection('tasks')}
            title="Open Tasks"
            aria-label="Open Tasks"
          >
            <ArrowUpRight size={15} />
          </button>
        </div>
      </div>

      {tab !== 'weekly' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1 }}>
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '8px',
                fontSize: '10.5px',
                color: 'var(--accent-bright)',
                fontFamily: 'var(--font-mono)',
                letterSpacing: '0.06em',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <Star size={11} />
                BIG 3 · DAILY PRIORITIES
              </span>
              <span>{majorDaily.length}/3</span>
            </div>

            <div className="priority-major-list">
              {[0, 1, 2].map((slotIndex) => {
                const item = majorDaily[slotIndex]
                if (!item) {
                  return (
                    <div
                      key={`slot-${slotIndex}`}
                      className="os-subcard"
                      style={{
                        padding: '11px 14px',
                        borderStyle: 'dashed',
                        color: 'var(--text-muted)',
                        fontSize: '12.5px',
                      }}
                    >
                      Priority {slotIndex + 1} — Empty slot
                    </div>
                  )
                }

                return (
                  <div
                    key={item.id}
                    className={`priority-major-card ${item.completed ? 'completed' : ''}`}
                  >
                    <button
                      type="button"
                      className={`priority-check ${item.completed ? 'checked' : ''}`}
                      onClick={() => togglePriority(item.id)}
                      aria-label={`Mark ${item.title} as ${
                        item.completed ? 'incomplete' : 'complete'
                      }`}
                    >
                      {item.completed && <Check size={13} strokeWidth={2.5} />}
                    </button>

                    <div className="priority-text-wrap">
                      <div className="priority-title">{item.title}</div>
                      <div className="priority-meta">
                        <span style={{ color: 'var(--accent-bright)' }}>P{slotIndex + 1}</span>
                        <span>·</span>
                        <span>{item.domain}</span>
                      </div>
                    </div>

                    <ActionMenu
                      ariaLabel="Priority actions"
                      items={[
                        {
                          label: item.completed ? 'Mark incomplete' : 'Mark complete',
                          icon: <Check size={13} />,
                          onClick: () => togglePriority(item.id),
                        },
                        {
                          label: 'Delete priority',
                          icon: <Trash2 size={13} />,
                          danger: true,
                          onClick: () => deletePriority(item.id),
                        },
                      ]}
                    />
                  </div>
                )
              })}
            </div>
          </div>

          {ordinaryDaily.length > 0 && (
            <div>
              <div
                style={{
                  marginBottom: '7px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  letterSpacing: '0.08em',
                  color: 'var(--text-muted)',
                }}
              >
                ADDITIONAL TASKS ({ordinaryDaily.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {ordinaryDaily.map((item) => (
                  <div
                    key={item.id}
                    className={`priority-row ${item.completed ? 'completed' : ''}`}
                  >
                    <button
                      type="button"
                      className={`priority-check ${item.completed ? 'checked' : ''}`}
                      onClick={() => togglePriority(item.id)}
                      style={{ width: '17px', height: '17px', borderRadius: '5px' }}
                    >
                      {item.completed && <Check size={11} strokeWidth={2.5} />}
                    </button>
                    <div className="priority-text-wrap">
                      <div className="priority-title" style={{ fontSize: '12.5px' }}>
                        {item.title}
                      </div>
                    </div>
                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      {item.domain}
                    </span>
                    <ActionMenu
                      ariaLabel="Task actions"
                      items={[
                        {
                          label: item.completed ? 'Mark incomplete' : 'Mark complete',
                          icon: <Check size={13} />,
                          onClick: () => togglePriority(item.id),
                        },
                        {
                          label: 'Delete task',
                          icon: <Trash2 size={13} />,
                          danger: true,
                          onClick: () => deletePriority(item.id),
                        },
                      ]}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
          {weeklyItems.length === 0 ? (
            <div
              className="os-subcard"
              style={{
                borderStyle: 'dashed',
                color: 'var(--text-muted)',
                fontSize: '12.5px',
                padding: '18px 16px',
              }}
            >
              No weekly priorities added yet. Use the field below to plan your key focus for this week.
            </div>
          ) : (
            weeklyItems.map((item) => (
              <div
                key={item.id}
                className={`priority-major-card ${item.completed ? 'completed' : ''}`}
              >
                <button
                  type="button"
                  className={`priority-check ${item.completed ? 'checked' : ''}`}
                  onClick={() => togglePriority(item.id)}
                >
                  {item.completed && <Check size={13} strokeWidth={2.5} />}
                </button>
                <div className="priority-text-wrap">
                  <div className="priority-title">{item.title}</div>
                  <div className="priority-meta">
                    <span>{item.domain}</span>
                  </div>
                </div>
                <ActionMenu
                  ariaLabel="Weekly priority actions"
                  items={[
                    {
                      label: item.completed ? 'Mark incomplete' : 'Mark complete',
                      icon: <Check size={13} />,
                      onClick: () => togglePriority(item.id),
                    },
                    {
                      label: 'Delete priority',
                      icon: <Trash2 size={13} />,
                      danger: true,
                      onClick: () => deletePriority(item.id),
                    },
                  ]}
                />
              </div>
            ))
          )}
        </div>
      )}

      <form className="priority-add-form" onSubmit={handleAdd}>
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder={
            tab === 'weekly'
              ? 'Add a weekly priority...'
              : majorDaily.length < 3
                ? `Add ${tab} priority ${majorDaily.length + 1} of 3...`
                : `Add an additional ${tab} task...`
          }
        />
        <select
          value={newDomain}
          onChange={(e) => setNewDomain(e.target.value as PriorityItem['domain'])}
          aria-label="Priority domain"
          style={{
            height: '35px',
            padding: '0 8px',
            borderRadius: '9px',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-input)',
            fontSize: '11.5px',
          }}
        >
          <option value="Project">Project</option>
          <option value="Finance">Finance</option>
          <option value="Health">Health</option>
          <option value="Career">Career</option>
          <option value="Personal">Personal</option>
        </select>
        <button type="submit" className="os-btn os-btn-primary" style={{ height: '35px' }}>
          <Plus size={14} />
          Add
        </button>
      </form>
    </article>
  )
}
