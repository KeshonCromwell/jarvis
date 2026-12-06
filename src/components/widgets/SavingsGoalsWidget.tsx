import { useState } from 'react'
import { Car, Pencil, Plus, Shield, Sparkles, X } from 'lucide-react'
import NumberInput from '../NumberInput'
import { useJarvis } from '../../store/useJarvis'
import type { SavingsGoal } from '../../types/jarvis'

function formatUsd(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)
}

function CircularGoalProgress({ percent }: { percent: number }) {
  const radius = 21
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, percent))
  const offset = circumference - (clamped / 100) * circumference

  return (
    <div className="goal-ring-wrap">
      <svg width="54" height="54" viewBox="0 0 54 54">
        <circle
          cx="27"
          cy="27"
          r={radius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.08)"
          strokeWidth="4"
        />
        <circle
          cx="27"
          cy="27"
          r={radius}
          fill="none"
          stroke={clamped >= 100 ? '#34d399' : '#e4e4e7'}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 27 27)"
        />
      </svg>
      <span className="goal-ring-label tabular">{Math.round(clamped)}%</span>
    </div>
  )
}

export default function SavingsGoalsWidget() {
  const { state, saveSavingsGoal, deleteSavingsGoal } = useJarvis()
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingGoalId, setEditingGoalId] = useState<string | undefined>(undefined)

  const [name, setName] = useState('')
  const [category, setCategory] = useState('Transportation')
  const [currentAmount, setCurrentAmount] = useState('0')
  const [targetAmount, setTargetAmount] = useState('')
  const [targetDate, setTargetDate] = useState('')

  const activeCount = state.savingsGoals.filter((g) => g.status === 'active').length
  const completedCount = state.savingsGoals.filter((g) => g.status === 'completed').length

  const filteredGoals = state.savingsGoals.filter((g) => {
    if (filter === 'all') return true
    return g.status === filter
  })

  function openNewGoal() {
    setEditingGoalId(undefined)
    setName('')
    setCategory('General')
    setCurrentAmount('0')
    setTargetAmount('')
    setTargetDate('')
    setModalOpen(true)
  }

  function openEditGoal(goal: SavingsGoal) {
    setEditingGoalId(goal.id)
    setName(goal.name)
    setCategory(goal.category)
    setCurrentAmount(String(goal.currentAmount))
    setTargetAmount(String(goal.targetAmount))
    setTargetDate(goal.targetDate)
    setModalOpen(true)
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    saveSavingsGoal({
      id: editingGoalId,
      name: name.trim(),
      category: category.trim() || 'General',
      currentAmount: Math.max(0, Number(currentAmount) || 0),
      targetAmount: Math.max(1, Number(targetAmount) || 1000),
      targetDate: targetDate.trim() || 'Flexible',
    })
    setModalOpen(false)
  }

  return (
    <article className="os-panel">
      <div className="os-panel-header">
        <div>
          <h2 className="os-panel-title">Savings Goals</h2>
          <p className="os-panel-subtitle">Track progress toward specific targets</p>
        </div>

        <button type="button" className="os-btn os-btn-primary" onClick={openNewGoal}>
          <Plus size={14} />
          New Goal
        </button>
      </div>

      {state.savingsGoals.length > 0 && (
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
              All <sup style={{ opacity: 0.65 }}>{state.savingsGoals.length}</sup>
            </button>
            <button
              type="button"
              className={`pill-tab ${filter === 'active' ? 'active' : ''}`}
              onClick={() => setFilter('active')}
            >
              Active <sup style={{ opacity: 0.65 }}>{activeCount}</sup>
            </button>
            <button
              type="button"
              className={`pill-tab ${filter === 'completed' ? 'active' : ''}`}
              onClick={() => setFilter('completed')}
            >
              Completed <sup style={{ opacity: 0.65 }}>{completedCount}</sup>
            </button>
          </div>
        </div>
      )}

      {state.savingsGoals.length === 0 ? (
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
          <CircularGoalProgress percent={0} />
          <div>
            <div style={{ fontSize: '13.5px', fontWeight: 500 }}>No savings goals yet</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '3px' }}>
              Create a goal such as a vehicle fund or emergency reserve.
            </div>
          </div>
          <button type="button" className="os-btn" onClick={openNewGoal}>
            <Plus size={13} />
            Create First Goal
          </button>
        </div>
      ) : (
        <div className="goals-stack">
          {filteredGoals.map((goal) => {
            const pct = Math.min(100, (goal.currentAmount / Math.max(1, goal.targetAmount)) * 100)
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount)
            const Icon =
              goal.category.toLowerCase().includes('transport') ||
              goal.name.toLowerCase().includes('vehicle') ||
              goal.name.toLowerCase().includes('car')
                ? Car
                : goal.category.toLowerCase().includes('security')
                ? Shield
                : Sparkles

            return (
              <div key={goal.id} className="os-subcard goal-card">
                <div className="goal-left">
                  <CircularGoalProgress percent={pct} />

                  <div className="goal-info">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Icon size={13} style={{ color: 'var(--accent-bright)', flexShrink: 0 }} />
                      <span className="goal-name">{goal.name}</span>
                    </div>
                    <div className="goal-amounts tabular">
                      {formatUsd(goal.currentAmount)}{' '}
                      <span style={{ color: 'var(--text-muted)' }}>
                        / {formatUsd(goal.targetAmount)}
                      </span>
                    </div>
                    <div className="goal-remaining tabular">
                      {remaining > 0
                        ? `${formatUsd(remaining)} remaining · ${goal.targetDate}`
                        : 'Goal reached'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="os-icon-btn"
                  onClick={() => openEditGoal(goal)}
                  title={`Edit ${goal.name}`}
                  aria-label={`Edit ${goal.name}`}
                >
                  <Pencil size={13} />
                </button>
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
                <h3 className="os-panel-title">
                  {editingGoalId ? 'Edit Savings Goal' : 'Create Savings Goal'}
                </h3>
                <p className="os-panel-subtitle">Saved locally on your device</p>
              </div>
              <button
                type="button"
                className="os-icon-btn"
                onClick={() => setModalOpen(false)}
              >
                <X size={15} />
              </button>
            </div>

            <form className="form-stack" onSubmit={handleSubmit}>
              <div className="field-group">
                <label htmlFor="goal-name">Goal Name</label>
                <input
                  id="goal-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Vehicle Fund"
                  required
                  autoFocus
                />
              </div>

              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="goal-current">Saved So Far ($)</label>
                  <NumberInput
                    id="goal-current"
                    min={0}
                    step="1"
                    value={currentAmount}
                    onValueChange={setCurrentAmount}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="goal-target">Target Amount ($)</label>
                  <NumberInput
                    id="goal-target"
                    min={1}
                    step="1"
                    placeholder="e.g., 25000"
                    value={targetAmount}
                    onValueChange={setTargetAmount}
                    required
                  />
                </div>
              </div>

              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="goal-category">Category</label>
                  <input
                    id="goal-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g., Transportation"
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="goal-date">Target Date</label>
                  <input
                    id="goal-date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    placeholder="e.g., Dec 2027"
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: editingGoalId ? 'space-between' : 'flex-end',
                  gap: '8px',
                  marginTop: '6px',
                }}
              >
                {editingGoalId && (
                  <button
                    type="button"
                    className="os-btn"
                    style={{
                      color: 'var(--rose)',
                      borderColor: 'rgba(248, 113, 113, 0.28)',
                    }}
                    onClick={() => {
                      deleteSavingsGoal(editingGoalId)
                      setModalOpen(false)
                    }}
                  >
                    Delete Goal
                  </button>
                )}

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="os-btn os-btn-ghost"
                    onClick={() => setModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="os-btn os-btn-primary">
                    {editingGoalId ? 'Save Changes' : 'Create Goal'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </article>
  )
}
