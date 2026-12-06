import { useState } from 'react'
import { ArrowUpRight, CreditCard, Landmark, Pencil, Plus, ShieldCheck, Trash2, X } from 'lucide-react'
import NumberInput from '../NumberInput'
import { useJarvis } from '../../store/useJarvis'
import type { BankAccount } from '../../types/jarvis'

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)
}

export default function FinancialOverviewWidget() {
  const {
    state,
    addAccount,
    updateAccountBalance,
    deleteAccount,
    updateMonthlySpending,
    updateSettings,
    setActiveSection,
  } = useJarvis()

  const [viewMode, setViewMode] = useState<'liquidity' | 'networth'>('liquidity')
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null)
  const [balanceInput, setBalanceInput] = useState('')
  const [editLastFourInput, setEditLastFourInput] = useState('')

  const [addingAccount, setAddingAccount] = useState(false)
  const [newAccName, setNewAccName] = useState('')
  const [newAccType, setNewAccType] = useState<BankAccount['type']>('checking')
  const [newAccLastFour, setNewAccLastFour] = useState('')
  const [newAccBalance, setNewAccBalance] = useState('')

  const [editingSpend, setEditingSpend] = useState(false)
  const [spendInput, setSpendInput] = useState(String(state.monthlySpending))
  const [budgetInput, setBudgetInput] = useState(String(state.monthlyBudget))

  const totalBankBalance = state.accounts.reduce((sum, acc) => sum + acc.balance, 0)
  const estimatedNetWorth =
    totalBankBalance + state.estimatedAssetsValue - state.estimatedLiabilities

  const showNetWorthView = viewMode === 'networth' && state.settings.showNetWorth
  const heroAmount = showNetWorthView ? estimatedNetWorth : totalBankBalance
  const spendRatio =
    state.monthlyBudget > 0
      ? Math.min(100, Math.round((state.monthlySpending / state.monthlyBudget) * 100))
      : 0

  function openAccountEditor(account: BankAccount) {
    setEditingAccount(account)
    setBalanceInput(String(account.balance))
    setEditLastFourInput(account.accountLastFour ?? '')
  }

  function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault()
    if (!editingAccount) return
    const parsed = Number(balanceInput)
    if (!Number.isNaN(parsed)) {
      updateAccountBalance(editingAccount.id, parsed, editLastFourInput.trim())
    }
    setEditingAccount(null)
  }

  function handleCreateAccount(e: React.FormEvent) {
    e.preventDefault()
    if (!newAccName.trim()) return
    addAccount({
      name: newAccName.trim(),
      type: newAccType,
      accountLastFour: newAccLastFour.trim() || undefined,
      balance: Math.max(0, Number(newAccBalance) || 0),
    })
    setNewAccName('')
    setNewAccLastFour('')
    setNewAccBalance('')
    setAddingAccount(false)
  }

  function handleSaveSpending(e: React.FormEvent) {
    e.preventDefault()
    const parsedSpend = Number(spendInput)
    const parsedBudget = Number(budgetInput)
    if (!Number.isNaN(parsedSpend) && !Number.isNaN(parsedBudget)) {
      updateMonthlySpending(parsedSpend, parsedBudget)
    }
    setEditingSpend(false)
  }

  return (
    <article className="os-panel">
      <div className="os-panel-header">
        <div>
          <h2 className="os-panel-title">Financial Overview</h2>
          <p className="os-panel-subtitle">Manual account balances & monthly spending</p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div className="pill-tabs" role="tablist" aria-label="Financial summary view">
            <button
              type="button"
              className={`pill-tab ${viewMode === 'liquidity' ? 'active' : ''}`}
              onClick={() => setViewMode('liquidity')}
            >
              Bank Balance
            </button>
            {state.settings.showNetWorth && (
              <button
                type="button"
                className={`pill-tab ${viewMode === 'networth' ? 'active' : ''}`}
                onClick={() => setViewMode('networth')}
              >
                Net Worth
              </button>
            )}
          </div>

          <button
            type="button"
            className="os-btn os-btn-primary"
            onClick={() => setAddingAccount(true)}
          >
            <Plus size={13} />
            Add Account
          </button>

          <button
            type="button"
            className="os-icon-btn"
            onClick={() => setActiveSection('finances')}
            title="Open Finances"
            aria-label="Open Finances"
          >
            <ArrowUpRight size={15} />
          </button>
        </div>
      </div>

      <div
        className={`finance-hero-stage ${
          state.settings.ambientGlowIntensity === 'subtle' ? 'glow-subtle' : ''
        }`}
      >
        <svg
          className="finance-wave-backdrop"
          viewBox="0 0 600 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0,78 C120,38 240,92 360,54 C460,24 530,62 600,40"
            fill="none"
            stroke="rgba(255, 255, 255, 0.12)"
            strokeWidth="1.2"
          />
          <path
            d="M0,88 C140,56 260,96 390,68 C490,46 545,76 600,58"
            fill="none"
            stroke="rgba(255, 255, 255, 0.06)"
            strokeWidth="1"
          />
        </svg>

        <div className="finance-hero-top">
          <div>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '10px',
                letterSpacing: '0.1em',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
              }}
            >
              {showNetWorthView ? 'Net Worth' : 'Total Bank Balance'}
            </span>

            <div className="finance-primary-figure">
              <span className="big-numeral tabular">{formatCurrency(heroAmount)}</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="mini-ctrl-btn"
              onClick={() =>
                updateSettings({ showNetWorth: !state.settings.showNetWorth })
              }
            >
              {state.settings.showNetWorth ? 'Hide Net Worth' : 'Show Net Worth'}
            </button>
            <button
              type="button"
              className="mini-ctrl-btn"
              onClick={() => {
                setSpendInput(String(state.monthlySpending))
                setBudgetInput(String(state.monthlyBudget))
                setEditingSpend(true)
              }}
            >
              <Pencil size={11} />
              {state.monthlyBudget > 0 ? 'Edit Spending' : 'Set Budget'}
            </button>
          </div>
        </div>

        <div className="finance-hero-bottom">
          <div className="spending-meter-wrap">
            <div className="spending-meter-label">
              <span>Monthly Spending</span>
              <span className="tabular" style={{ color: 'var(--text-primary)' }}>
                {state.monthlyBudget > 0
                  ? `${formatCurrency(state.monthlySpending)} / ${formatCurrency(
                      state.monthlyBudget
                    )} (${spendRatio}%)`
                  : `${formatCurrency(state.monthlySpending)} · No budget set`}
              </span>
            </div>
            <div className="spending-meter-track">
              <div className="spending-meter-fill" style={{ width: `${spendRatio}%` }} />
            </div>
          </div>

          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', textAlign: 'right' }}>
            {state.accounts.length === 0
              ? 'Add an account to start tracking'
              : `${state.accounts.length} account${state.accounts.length === 1 ? '' : 's'} tracked`}
          </div>
        </div>
      </div>

      {state.accounts.length === 0 ? (
        <div
          className="os-subcard"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ fontSize: '13px', fontWeight: 500 }}>No accounts added yet</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Add checking, savings, or cash accounts manually.
            </div>
          </div>
          <button
            type="button"
            className="os-btn"
            onClick={() => setAddingAccount(true)}
          >
            <Plus size={13} />
            Add First Account
          </button>
        </div>
      ) : (
        <div className="accounts-strip">
          {state.accounts.map((account) => {
            const Icon =
              account.type === 'checking'
                ? CreditCard
                : account.type === 'savings'
                ? Landmark
                : ShieldCheck

            return (
              <button
                key={account.id}
                type="button"
                className="os-subcard account-tile"
                onClick={() => openAccountEditor(account)}
                style={{ textAlign: 'left' }}
                title="Click to edit balance"
              >
                <div className="account-tile-head">
                  <span className="account-tile-name">
                    {account.name}
                    {account.accountLastFour ? (
                      <span
                        style={{
                          marginLeft: '6px',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '10.5px',
                          color: 'var(--text-muted)',
                        }}
                      >
                        •••• {account.accountLastFour}
                      </span>
                    ) : null}
                  </span>
                  <span className="os-icon-tile" style={{ width: '28px', height: '28px' }}>
                    <Icon size={14} />
                  </span>
                </div>

                <div className="account-tile-balance tabular">
                  {formatCurrency(account.balance)}
                </div>

                <div className="account-tile-foot">
                  <span>{account.lastUpdated}</span>
                  <span style={{ color: 'var(--accent-bright)' }}>Edit</span>
                </div>
              </button>
            )
          })}
        </div>
      )}

      {addingAccount && (
        <div className="modal-backdrop" onClick={() => setAddingAccount(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="os-panel-header" style={{ marginBottom: '14px' }}>
              <div>
                <h3 className="os-panel-title">Add Account</h3>
                <p className="os-panel-subtitle">Stored locally · manual entry</p>
              </div>
              <button
                type="button"
                className="os-icon-btn"
                onClick={() => setAddingAccount(false)}
              >
                <X size={15} />
              </button>
            </div>

            <form className="form-stack" onSubmit={handleCreateAccount}>
              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="new-acc-type">Type</label>
                  <select
                    id="new-acc-type"
                    value={newAccType}
                    onChange={(e) => setNewAccType(e.target.value as BankAccount['type'])}
                  >
                    <option value="checking">Checking</option>
                    <option value="savings">Savings</option>
                    <option value="reserve">Cash / Reserve</option>
                    <option value="investment">Investment</option>
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor="new-acc-name">Account Name</label>
                  <input
                    id="new-acc-name"
                    value={newAccName}
                    onChange={(e) => setNewAccName(e.target.value)}
                    placeholder="e.g., Main Checking"
                    required
                    autoFocus
                  />
                </div>
              </div>

              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="new-acc-last4">Last 4 / Account #</label>
                  <input
                    id="new-acc-last4"
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    value={newAccLastFour}
                    onChange={(e) => setNewAccLastFour(e.target.value)}
                    placeholder="e.g., 4821"
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="new-acc-balance">Current Balance ($)</label>
                  <NumberInput
                    id="new-acc-balance"
                    min={0}
                    step="0.01"
                    value={newAccBalance}
                    onValueChange={setNewAccBalance}
                    placeholder="0"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="os-btn os-btn-ghost"
                  onClick={() => setAddingAccount(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="os-btn os-btn-primary">
                  Add Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingAccount && (
        <div className="modal-backdrop" onClick={() => setEditingAccount(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="os-panel-header" style={{ marginBottom: '14px' }}>
              <div>
                <h3 className="os-panel-title">Update {editingAccount.name}</h3>
                <p className="os-panel-subtitle">Manual balance entry</p>
              </div>
              <button
                type="button"
                className="os-icon-btn"
                onClick={() => setEditingAccount(null)}
              >
                <X size={15} />
              </button>
            </div>

            <form className="form-stack" onSubmit={handleSaveAccount}>
              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="account-balance-input">Current Balance (USD)</label>
                  <NumberInput
                    id="account-balance-input"
                    min={0}
                    step="0.01"
                    value={balanceInput}
                    onValueChange={setBalanceInput}
                    autoFocus
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="account-last4-input">Last 4 / Account #</label>
                  <input
                    id="account-last4-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    value={editLastFourInput}
                    onChange={(e) => setEditLastFourInput(e.target.value)}
                    placeholder="e.g., 4821"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <button
                  type="button"
                  className="os-btn"
                  style={{ color: 'var(--rose)', borderColor: 'rgba(248, 113, 113, 0.28)' }}
                  onClick={() => {
                    deleteAccount(editingAccount.id)
                    setEditingAccount(null)
                  }}
                >
                  <Trash2 size={13} />
                  Remove
                </button>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="os-btn os-btn-ghost"
                    onClick={() => setEditingAccount(null)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="os-btn os-btn-primary">
                    Save Balance
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingSpend && (
        <div className="modal-backdrop" onClick={() => setEditingSpend(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="os-panel-header" style={{ marginBottom: '14px' }}>
              <div>
                <h3 className="os-panel-title">Monthly Spending</h3>
                <p className="os-panel-subtitle">Set your monthly spending & budget target</p>
              </div>
              <button
                type="button"
                className="os-icon-btn"
                onClick={() => setEditingSpend(false)}
              >
                <X size={15} />
              </button>
            </div>

            <form className="form-stack" onSubmit={handleSaveSpending}>
              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="spend-input">Spent This Month ($)</label>
                  <NumberInput
                    id="spend-input"
                    min={0}
                    step="1"
                    value={spendInput}
                    onValueChange={setSpendInput}
                    autoFocus
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="budget-input">Monthly Budget ($)</label>
                  <NumberInput
                    id="budget-input"
                    min={0}
                    step="1"
                    value={budgetInput}
                    onValueChange={setBudgetInput}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="os-btn os-btn-ghost"
                  onClick={() => setEditingSpend(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="os-btn os-btn-primary">
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </article>
  )
}
