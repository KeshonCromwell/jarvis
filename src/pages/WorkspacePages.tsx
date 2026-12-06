import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar as CalendarIcon,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Dumbbell,
  FileText,
  FolderPlus,
  Mail,
  NotebookPen,
  Pencil,
  Pin,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Wallet,
  X,
} from 'lucide-react'
import ActionMenu from '../components/ActionMenu'
import NumberInput from '../components/NumberInput'
import RichNoteEditor from '../components/RichNoteEditor'
import SavingsGoalsWidget from '../components/widgets/SavingsGoalsWidget'
import UpcomingResponsibilitiesWidget from '../components/widgets/UpcomingResponsibilitiesWidget'
import { useJarvis } from '../store/useJarvis'
import type {
  AccountTransaction,
  BankAccount,
  BillItem,
  NoteEntry,
  PriorityItem,
  ResponsibilityItem,
} from '../types/jarvis'
import {
  doesBillOccurOnCalendarDay,
  doesResponsibilityOccurOnCalendarDay,
  formatShortDueDate,
  formatTime12h,
  getBillAmountForMonth,
  getBillCycleStatus,
  getBillRemainingForMonth,
  getCurrentMonthKey,
  isBillPaidForMonth,
  toIsoDate,
} from '../utils/bills'
import { parseBillEmail, SAMPLE_UTILITY_EMAIL } from '../utils/billEmailParser'
import { getDateFitnessSnapshot, type DateFitnessSnapshot } from '../utils/fitnessEngine'
import {
  ensureBillIngestToken,
  fetchPendingBillEmails,
  fetchRecentBillEmails,
  getSupabaseClient,
  markBillInboxEventStatus,
  subscribeToBillInboxEvents,
  type BillInboxEvent,
} from '../utils/supabaseSync'

function getLocalTodayIso(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatUsd(val: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(val)
}

function formatUsdExact(val: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val)
}

const TX_CATEGORIES = [
  'Food & Dining',
  'Auto & Gas',
  'Bills & Utilities',
  'Shopping',
  'Subscriptions',
  'Health & Fitness',
  'Entertainment',
  'Income / Deposit',
  'Transfer',
  'Other',
]

const BILL_CATEGORIES = [
  'Rent / Housing',
  'Utility',
  'Subscription',
  'Auto / Insurance',
  'Phone / Internet',
  'Other',
]

export function FinancesPage() {
  const {
    state,
    cloudSync,
    updateSettings,
    addAccount,
    updateAccountBalance,
    deleteAccount,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addBill,
    upsertBillFromEmail,
    updateBill,
    setBillAmountForMonth,
    logBillPayment,
    toggleBillPaid,
    deleteBill,
  } = useJarvis()
  const [name, setName] = useState('')
  const [type, setType] = useState<BankAccount['type']>('checking')
  const [accountLastFour, setAccountLastFour] = useState('')
  const [balance, setBalance] = useState('')

  const [billName, setBillName] = useState('')
  const [billCategory, setBillCategory] = useState('Rent / Housing')
  const [customBillCategory, setCustomBillCategory] = useState('')
  const [billAmount, setBillAmount] = useState('')
  const [billDueDate, setBillDueDate] = useState(() => getLocalTodayIso())
  const billDateRef = useRef<HTMLInputElement>(null)
  const [billFrequency, setBillFrequency] = useState<BillItem['frequency']>('Monthly')
  const [billRecurring, setBillRecurring] = useState(true)
  const [billAutopay, setBillAutopay] = useState(false)
  const [billVariableAmount, setBillVariableAmount] = useState(false)
  const [editingBillId, setEditingBillId] = useState<string | null>(null)
  const [editBillAmountInput, setEditBillAmountInput] = useState('')
  const [editBillPastDueInput, setEditBillPastDueInput] = useState('')
  const [editBillMinDueInput, setEditBillMinDueInput] = useState('')
  const [payingBillId, setPayingBillId] = useState<string | null>(null)
  const [partialPayInput, setPartialPayInput] = useState('')

  const [emailSyncOpen, setEmailSyncOpen] = useState(false)
  const [emailSyncTab, setEmailSyncTab] = useState<'paste' | 'gmail'>('gmail')
  const [rawBillEmailText, setRawBillEmailText] = useState('')
  const [emailTargetBillId, setEmailTargetBillId] = useState<string>('auto')
  const [emailSyncMsg, setEmailSyncMsg] = useState<string | null>(null)
  const [ingestToken, setIngestToken] = useState<string | null>(null)
  const [ingestBusy, setIngestBusy] = useState(false)
  const [pendingInboxEmails, setPendingInboxEmails] = useState<BillInboxEvent[]>([])
  const [recentInboxEmails, setRecentInboxEmails] = useState<BillInboxEvent[]>([])
  const [pendingAmountDrafts, setPendingAmountDrafts] = useState<Record<string, string>>({})
  const [showScriptPreview, setShowScriptPreview] = useState(false)
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null)
  const [watchSenderDraft, setWatchSenderDraft] = useState('')

  const [selectedAccountId, setSelectedAccountId] = useState<string>('')
  const [txDirection, setTxDirection] = useState<'out' | 'in'>('out')
  const [txDesc, setTxDesc] = useState('')
  const [txAmount, setTxAmount] = useState('')
  const [txCategory, setTxCategory] = useState('Food & Dining')
  const [customCategory, setCustomCategory] = useState('')
  const [txDate, setTxDate] = useState(() => getLocalTodayIso())
  const dateInputRef = useRef<HTMLInputElement>(null)
  const [txNote, setTxNote] = useState('')
  const [txSyncBalance, setTxSyncBalance] = useState(true)
  const [txFilter, setTxFilter] = useState<'all' | 'out' | 'in'>('all')
  const [txSearch, setTxSearch] = useState('')

  const [editingTx, setEditingTx] = useState<AccountTransaction | null>(null)
  const [editTxDir, setEditTxDir] = useState<'out' | 'in'>('out')
  const [editTxDesc, setEditTxDesc] = useState('')
  const [editTxAmount, setEditTxAmount] = useState('')
  const [editTxCategory, setEditTxCategory] = useState('Food & Dining')
  const [editCustomCat, setEditCustomCat] = useState('')
  const [editTxDate, setEditTxDate] = useState('')
  const [editTxNote, setEditTxNote] = useState('')
  const editDateRef = useRef<HTMLInputElement>(null)

  function openEditTx(tx: AccountTransaction) {
    setEditingTx(tx)
    setEditTxDir(tx.direction)
    setEditTxDesc(tx.description)
    setEditTxAmount(String(tx.amount))
    if (TX_CATEGORIES.includes(tx.category) && tx.category !== 'Other') {
      setEditTxCategory(tx.category)
      setEditCustomCat('')
    } else {
      setEditTxCategory('Other')
      setEditCustomCat(tx.category === 'Other' ? '' : tx.category)
    }
    setEditTxDate(tx.date)
    setEditTxNote(tx.note ?? '')
  }

  function handleSaveEditTx(e: React.FormEvent) {
    e.preventDefault()
    if (!editingTx || !editTxDesc.trim()) return
    const parsed = Number(editTxAmount)
    if (Number.isNaN(parsed) || parsed <= 0) return

    const resolvedCat =
      editTxCategory === 'Other' ? editCustomCat.trim() || 'Other' : editTxCategory

    updateTransaction(editingTx.id, {
      direction: editTxDir,
      description: editTxDesc.trim(),
      amount: parsed,
      category: resolvedCat,
      date: editTxDate || editingTx.date,
      note: editTxNote.trim() || undefined,
    })
    setEditingTx(null)
  }

  const totalBank = state.accounts.reduce((s, a) => s + a.balance, 0)

  const activeAccount =
    state.accounts.find((a) => a.id === selectedAccountId) ?? state.accounts[0] ?? null

  const accountTransactions = activeAccount
    ? state.transactions.filter((t) => t.accountId === activeAccount.id)
    : []

  const totalIn = accountTransactions
    .filter((t) => t.direction === 'in')
    .reduce((sum, t) => sum + t.amount, 0)
  const totalOut = accountTransactions
    .filter((t) => t.direction === 'out')
    .reduce((sum, t) => sum + t.amount, 0)
  const netFlow = totalIn - totalOut

  const filteredTransactions = accountTransactions.filter((t) => {
    if (txFilter !== 'all' && t.direction !== txFilter) return false
    if (
      txSearch.trim() &&
      !t.description.toLowerCase().includes(txSearch.trim().toLowerCase()) &&
      !t.category.toLowerCase().includes(txSearch.trim().toLowerCase())
    ) {
      return false
    }
    return true
  })

  function handleAddAccount(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    addAccount({
      name: name.trim(),
      type,
      accountLastFour: accountLastFour.trim() || undefined,
      balance: Math.max(0, Number(balance) || 0),
    })
    setName('')
    setAccountLastFour('')
    setBalance('')
  }

  function handleAddBill(e: React.FormEvent) {
    e.preventDefault()
    if (!billName.trim()) return
    const parsedAmount = Number(billAmount)
    if (Number.isNaN(parsedAmount) || parsedAmount < 0) return

    const resolvedCat =
      billCategory === 'Other' ? customBillCategory.trim() || 'Other' : billCategory

    addBill({
      name: billName.trim(),
      category: resolvedCat,
      amount: parsedAmount,
      dueDate: billDueDate || getLocalTodayIso(),
      frequency: billRecurring ? (billFrequency === 'One-Time' ? 'Monthly' : billFrequency) : 'One-Time',
      isRecurring: billRecurring,
      isVariableAmount: billVariableAmount,
      autopay: billAutopay,
    })

    setBillName('')
    setBillAmount('')
    setCustomBillCategory('')
    setBillRecurring(true)
    setBillAutopay(false)
    setBillVariableAmount(false)
  }

  const nowDate = new Date()
  const currentMonthKey = getCurrentMonthKey(nowDate)
  const totalBillsAmount = state.bills.reduce(
    (sum, b) => sum + getBillAmountForMonth(b, currentMonthKey),
    0
  )
  const totalBillsRemaining = state.bills.reduce(
    (sum, b) => sum + getBillRemainingForMonth(b, currentMonthKey),
    0
  )
  const sortedBills = [...state.bills].sort((a, b) => a.dueDate.localeCompare(b.dueDate))

  const parsedEmailPreview = rawBillEmailText.trim()
    ? parseBillEmail({ body: rawBillEmailText })
    : null

  function parseWatchSenders(raw: string): string[] {
    const seen = new Set<string>()
    const result: string[] = []
    for (const part of raw.split(/[\n,;]+/)) {
      let cleaned = part.trim()
      if (!cleaned) continue
      const angleMatch = cleaned.match(/<([^>]+@[^>]+)>/)
      if (angleMatch) cleaned = angleMatch[1].trim()
      cleaned = cleaned.replace(/^@+/, '').trim()
      if (!cleaned) continue
      const key = cleaned.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        result.push(cleaned)
      }
    }
    return result
  }

  function formatGmailFromClause(sender: string): string {
    return /\s/.test(sender) ? `from:"${sender.replace(/"/g, '')}"` : `from:${sender}`
  }

  function buildAppsScriptSnippet(senders: string[], targetWebhookUrl: string): string {
    const query =
      senders.length > 0
        ? `(${senders.map(formatGmailFromClause).join(' OR ')}) newer_than:90d`
        : ''
    return `function syncJarvisBills() {
  var webhookUrl = '${targetWebhookUrl}';
  var query = '${query.replace(/'/g, "\\'")}';
  if (!query) {
    Logger.log('No company emails configured yet.');
    return;
  }
  var props = PropertiesService.getScriptProperties();
  var cutoffMs = Date.now() - 90 * 24 * 60 * 60 * 1000;
  var threads = GmailApp.search(query, 0, 50);
  var queue = [];
  for (var i = 0; i < threads.length; i++) {
    var msgs = threads[i].getMessages();
    for (var j = 0; j < msgs.length; j++) {
      var m = msgs[j];
      if (m.getDate().getTime() < cutoffMs) continue;
      var msgKey = 'sent_v3_' + m.getId();
      if (props.getProperty(msgKey)) continue;
      queue.push({ msg: m, key: msgKey, ts: m.getDate().getTime() });
    }
  }
  queue.sort(function(a, b) { return a.ts - b.ts; });
  var syncedCount = 0;
  for (var k = 0; k < queue.length; k++) {
    var item = queue[k];
    var m = item.msg;
    var res = UrlFetchApp.fetch(webhookUrl, {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      payload: JSON.stringify({
        from: m.getFrom(),
        subject: m.getSubject(),
        date: m.getDate().toISOString(),
        body: m.getPlainBody(),
        html: m.getBody()
      })
    });
    var code = res.getResponseCode();
    var bodyText = res.getContentText();
    if (code >= 200 && code < 300) {
      props.setProperty(item.key, '1');
      syncedCount++;
      Logger.log((m.getSubject() || '(no subject)') + ' -> HTTP ' + code + ': ' + bodyText);
    } else {
      throw new Error('HTTP ' + code + ': ' + bodyText);
    }
  }
  Logger.log('Matched ' + threads.length + ' thread(s), checked ' + syncedCount + ' email(s) oldest-to-newest.');
}`
  }

  const autoApplyBills = state.settings.billAutoApply !== false
  const watchSenderList = parseWatchSenders(state.settings.billWatchSenders ?? '')

  function saveWatchSenders(extraRaw?: string): string[] {
    const combinedRaw = [state.settings.billWatchSenders ?? '', extraRaw ?? watchSenderDraft]
      .filter((s) => s.trim().length > 0)
      .join(', ')
    const nextList = parseWatchSenders(combinedRaw)
    updateSettings({ billWatchSenders: nextList.join(', ') })
    setWatchSenderDraft('')
    if (nextList.length > 0) {
      setEmailSyncMsg(
        `Saved ${nextList.length === 1 ? 'company' : `${nextList.length} companies`} (${nextList.join(', ')}). Click "Copy Gmail Script" and paste into script.google.com → Save → Run.`
      )
    } else {
      setEmailSyncMsg('Type a company email or domain first (example: duke-energy.com).')
    }
    return nextList
  }

  function broadenWatchSender(senderToReplace: string, domainPart: string) {
    const cleanDomain = domainPart.trim().toLowerCase()
    const filtered = watchSenderList.filter((s) => {
      const low = s.toLowerCase()
      return low !== senderToReplace.toLowerCase() && !low.endsWith(`@${cleanDomain}`) && low !== cleanDomain
    })
    const nextList = [...filtered, domainPart.trim()]
    updateSettings({ billWatchSenders: nextList.join(', ') })
    setEmailSyncMsg(
      `Switched to @${domainPart} so every email from that company is watched. Click "Copy Gmail Script" and paste into script.google.com → Save → Run.`
    )
  }

  function removeWatchSender(senderToRemove: string) {
    const nextList = watchSenderList.filter(
      (s) => s.toLowerCase() !== senderToRemove.toLowerCase()
    )
    updateSettings({ billWatchSenders: nextList.join(', ') })
    setEmailSyncMsg(
      nextList.length > 0
        ? `Removed "${senderToRemove}". Click "Copy Gmail Script" to update your Google script.`
        : `Removed "${senderToRemove}". Add a company email or domain above when ready.`
    )
  }

  async function refreshGmailSyncState(generateIfMissing = false, manualCheck = false) {
    const client = getSupabaseClient()
    if (!client || !cloudSync.userId) return
    setIngestBusy(true)
    try {
      if (generateIfMissing || !ingestToken) {
        const keyRes = await ensureBillIngestToken(client, cloudSync.userId)
        if (keyRes.token) setIngestToken(keyRes.token)
        else if (keyRes.error) setEmailSyncMsg(keyRes.error)
      }
      const [inboxRes, recentRes] = await Promise.all([
        fetchPendingBillEmails(client, cloudSync.userId),
        fetchRecentBillEmails(client, cloudSync.userId, 8),
      ])
      if (recentRes.error) {
        setEmailSyncMsg(recentRes.error)
      } else {
        setRecentInboxEmails(recentRes.events)
      }
      if (!inboxRes.error) {
        const chronologicalEvents = [...inboxRes.events].sort((a, b) =>
          a.receivedAt.localeCompare(b.receivedAt)
        )
        const autoApplicable = autoApplyBills
          ? chronologicalEvents.filter((ev) => ev.amount !== null && ev.amount > 0)
          : []
        const remainingPending = autoApplyBills
          ? inboxRes.events.filter((ev) => ev.amount === null || ev.amount <= 0)
          : inboxRes.events

        if (autoApplicable.length > 0) {
          let appliedCount = 0
          for (const ev of autoApplicable) {
            upsertBillFromEmail(ev)
            await markBillInboxEventStatus(client, ev.id, 'applied')
            appliedCount++
          }
          setPendingInboxEmails(remainingPending)
          const refreshedRecent = await fetchRecentBillEmails(client, cloudSync.userId, 8)
          if (!refreshedRecent.error) setRecentInboxEmails(refreshedRecent.events)
          if (appliedCount > 0) {
            setEmailSyncMsg(
              `Synced ${appliedCount} incoming bill ${appliedCount === 1 ? 'update' : 'updates'} automatically from Gmail.`
            )
          }
        } else {
          setPendingInboxEmails(remainingPending)
          if (manualCheck && remainingPending.length === 0 && !recentRes.error) {
            if (recentRes.events.length === 0) {
              setEmailSyncMsg(
                'No emails have arrived from Google Apps Script yet. Click "Copy Gmail Script", paste it over the old code in script.google.com → Save → click Run once.'
              )
            } else {
              setEmailSyncMsg(
                `Checked — ${recentRes.events.length} recent email(s) synced (listed below). Use Re-apply if you need to re-add one to Finances.`
              )
            }
          } else if (manualCheck && remainingPending.length > 0) {
            setEmailSyncMsg(
              `Found ${remainingPending.length} email(s) that did not list a dollar amount — enter the balance below to add to Finances.`
            )
          }
        }
      } else {
        setEmailSyncMsg(inboxRes.error)
      }
    } finally {
      setIngestBusy(false)
    }
  }

  useEffect(() => {
    const uid = cloudSync.userId
    const client = getSupabaseClient()
    if (!uid || !client) return
    let active = true
    void (async () => {
      const keyRes = await ensureBillIngestToken(client, uid)
      if (!active) return
      if (keyRes.token) setIngestToken(keyRes.token)
    })()

    const unsubscribeInbox = subscribeToBillInboxEvents(client, uid, () => {
      if (active) void refreshGmailSyncState(false, false)
    })
    return () => {
      active = false
      unsubscribeInbox()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudSync.userId])

  useEffect(() => {
    const uid = cloudSync.userId
    const client = getSupabaseClient()
    if (!uid || !client) return
    if (cloudSync.status === 'connecting') return
    let active = true
    void (async () => {
      const [inboxRes, recentRes] = await Promise.all([
        fetchPendingBillEmails(client, uid),
        fetchRecentBillEmails(client, uid, 8),
      ])
      if (!active) return
      if (!recentRes.error) setRecentInboxEmails(recentRes.events)
      if (inboxRes.error) return
      const chronologicalEvents = [...inboxRes.events].sort((a, b) =>
        a.receivedAt.localeCompare(b.receivedAt)
      )
      const autoApplicable = autoApplyBills
        ? chronologicalEvents.filter((ev) => ev.amount !== null && ev.amount > 0)
        : []
      const remainingPending = autoApplyBills
        ? inboxRes.events.filter((ev) => ev.amount === null || ev.amount <= 0)
        : inboxRes.events

      if (autoApplicable.length > 0) {
        for (const ev of autoApplicable) {
          upsertBillFromEmail(ev)
          await markBillInboxEventStatus(client, ev.id, 'applied')
        }
        setPendingInboxEmails(remainingPending)
        const refreshedRecent = await fetchRecentBillEmails(client, uid, 8)
        if (active && !refreshedRecent.error) setRecentInboxEmails(refreshedRecent.events)
        if (active) {
          setEmailSyncMsg(
            `Synced ${autoApplicable.length} incoming bill ${
              autoApplicable.length === 1 ? 'update' : 'updates'
            } automatically from Gmail.`
          )
        }
      } else {
        setPendingInboxEmails(remainingPending)
      }
    })()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudSync.userId, cloudSync.status, autoApplyBills])

  function applyParsedBillToTracker(data: {
    billName: string
    category: string
    sender?: string
    amount: number | null
    pastDueAmount: number | null
    minimumDue: number | null
    dueDate: string | null
    preferredBillId?: string
  }) {
    const cleanName = data.billName.trim() || 'Utility Bill'
    const normalizedAmount = data.amount ?? 0
    const dueIso = data.dueDate || getLocalTodayIso()
    upsertBillFromEmail(data)
    setEmailSyncMsg(
      `Applied "${cleanName}" (${formatUsdExact(normalizedAmount)}, due ${formatShortDueDate(dueIso)}) to Bills.`
    )
  }

  function copyHelperText(label: string, value: string): boolean {
    let copied = false
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value).catch(() => {})
      copied = true
    }
    try {
      const ta = document.createElement('textarea')
      ta.value = value
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      copied = document.execCommand('copy') || copied
      document.body.removeChild(ta)
    } catch {
      // Ignore fallback error
    }
    setCopiedLabel(label)
    window.setTimeout(() => setCopiedLabel(null), 2200)
    return copied
  }

  const webhookOrigin =
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
      ? window.location.origin
      : 'https://jarvis-eight-tau-74.vercel.app'
  const webhookUrl = ingestToken
    ? `${webhookOrigin}/api/inbound-bill?token=${ingestToken}`
    : `${webhookOrigin}/api/inbound-bill?token=YOUR_TOKEN`

  function handleAddTransaction(e: React.FormEvent) {
    e.preventDefault()
    if (!activeAccount || !txDesc.trim()) return
    const parsedAmount = Number(txAmount)
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) return

    const resolvedCategory =
      txCategory === 'Other' ? customCategory.trim() || 'Other' : txCategory

    addTransaction(
      {
        accountId: activeAccount.id,
        direction: txDirection,
        description: txDesc.trim(),
        amount: parsedAmount,
        category: resolvedCategory,
        date: txDate || getLocalTodayIso(),
        note: txNote.trim() || undefined,
      },
      txSyncBalance
    )

    setTxDesc('')
    setTxAmount('')
    setCustomCategory('')
    setTxNote('')
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <div className="page-header-eyebrow">FINANCES</div>
          <h1>Finances</h1>
        </div>
        <span className="badge-delta accent tabular">
          Total Bank Balance {formatUsd(totalBank)}
        </span>
      </div>

      <div className="workspace-grid-2">
        <article className="os-panel">
          <div className="os-panel-header">
            <div>
              <h2 className="os-panel-title">Accounts</h2>
              <p className="os-panel-subtitle">Manual balances stored locally</p>
            </div>
            <span className="os-icon-tile">
              <Wallet size={16} />
            </span>
          </div>

          {state.accounts.length === 0 ? (
            <div
              className="os-subcard"
              style={{
                borderStyle: 'dashed',
                color: 'var(--text-muted)',
                fontSize: '12.5px',
                marginBottom: '16px',
              }}
            >
              No accounts added yet. Add your checking, savings, or cash accounts below.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
              {state.accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="os-subcard"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '13.5px', fontWeight: 500 }}>{acc.name}</span>
                      {acc.accountLastFour && (
                        <span
                          className="tabular"
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '10.5px',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            border: '1px solid var(--border-subtle)',
                            background: 'rgba(255, 255, 255, 0.03)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          •••• {acc.accountLastFour}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {acc.type.toUpperCase()} · {acc.lastUpdated}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={12}
                      aria-label={`${acc.name} account number`}
                      placeholder="Last 4"
                      value={acc.accountLastFour ?? ''}
                      onChange={(e) =>
                        updateAccountBalance(acc.id, acc.balance, e.target.value)
                      }
                      style={{
                        width: '78px',
                        padding: '6px 8px',
                        borderRadius: '8px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-input)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '11.5px',
                        textAlign: 'center',
                      }}
                    />
                    <NumberInput
                      ariaLabel={`${acc.name} balance`}
                      min={0}
                      step="0.01"
                      value={acc.balance}
                      onValueChange={(val) => updateAccountBalance(acc.id, Number(val) || 0)}
                      style={{ width: '126px' }}
                      inputStyle={{ textAlign: 'right', padding: '6px 4px 6px 8px' }}
                    />
                    <ActionMenu
                      ariaLabel="Account actions"
                      items={[
                        {
                          label: 'Reset balance to $0',
                          onClick: () => updateAccountBalance(acc.id, 0),
                        },
                        {
                          label: 'Delete account',
                          icon: <Trash2 size={13} />,
                          danger: true,
                          onClick: () => deleteAccount(acc.id),
                        },
                      ]}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <form className="form-stack" onSubmit={handleAddAccount}>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>
              Add Account
            </div>
            <div className="field-row-2">
              <select
                value={type}
                onChange={(e) => setType(e.target.value as BankAccount['type'])}
                aria-label="Account type"
                style={{
                  minWidth: 0,
                  padding: '9px 8px',
                  borderRadius: '9px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-input)',
                  fontSize: '12px',
                }}
              >
                <option value="checking">Checking</option>
                <option value="savings">Savings</option>
                <option value="reserve">Cash / Reserve</option>
                <option value="investment">Investment</option>
              </select>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Account name"
                style={{
                  minWidth: 0,
                  padding: '9px 11px',
                  borderRadius: '9px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-input)',
                  fontSize: '12.5px',
                }}
              />
              <input
                type="text"
                inputMode="numeric"
                maxLength={12}
                value={accountLastFour}
                onChange={(e) => setAccountLastFour(e.target.value)}
                placeholder="Last 4 #"
                aria-label="Account last four digits"
                style={{
                  minWidth: 0,
                  padding: '9px 10px',
                  borderRadius: '9px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-input)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '12px',
                }}
              />
              <NumberInput
                ariaLabel="New account balance"
                min={0}
                step="0.01"
                value={balance}
                onValueChange={setBalance}
                placeholder="Balance $"
              />
            </div>
            <button type="submit" className="os-btn os-btn-primary" style={{ alignSelf: 'flex-start' }}>
              <Plus size={14} />
              Add Account
            </button>
          </form>
        </article>

        <SavingsGoalsWidget />
      </div>

      {/* Dedicated Bills & Subscriptions Section */}
      <article className="os-panel" style={{ marginTop: '16px' }}>
        <div className="os-panel-header">
          <div>
            <h2 className="os-panel-title">Bills & Subscriptions</h2>
            <p className="os-panel-subtitle">
              Keep every bill in plain sight · recurring dates automatically appear on Calendar
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              className="badge-delta tabular"
              style={{
                background: 'rgba(255, 255, 255, 0.045)',
                border: '1px solid var(--border-medium)',
                color: 'var(--text-primary)',
              }}
            >
              {state.bills.length} {state.bills.length === 1 ? 'bill' : 'bills'} ·{' '}
              {formatUsdExact(totalBillsAmount)}/mo
            </span>
            {totalBillsRemaining > 0 && totalBillsRemaining < totalBillsAmount && (
              <span className="badge-delta amber tabular">
                {formatUsdExact(totalBillsRemaining)} remaining
              </span>
            )}
            <button
              type="button"
              className={`os-btn ${emailSyncOpen ? 'os-btn-primary' : ''}`}
              style={{ height: '30px', padding: '0 11px', fontSize: '11.5px' }}
              onClick={() => {
                const next = !emailSyncOpen
                setEmailSyncOpen(next)
                setEmailSyncMsg(null)
                if (next && cloudSync.userId) {
                  void refreshGmailSyncState(false)
                }
              }}
            >
              <Mail size={13} />
              Email Sync
              {pendingInboxEmails.length > 0 && (
                <span className="badge-delta positive" style={{ padding: '1px 5px', fontSize: '9.5px' }}>
                  {pendingInboxEmails.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {emailSyncOpen && (
          <div
            className="os-subcard"
            style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '14px' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: '13.5px', fontWeight: 550 }}>Bill Email Sync</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  Watch billing companies in Gmail to auto-create and update bills on Finances
                </div>
              </div>
              <div className="pill-tabs">
                <button
                  type="button"
                  className={`pill-tab ${emailSyncTab === 'gmail' ? 'active' : ''}`}
                  onClick={() => {
                    setEmailSyncTab('gmail')
                    if (cloudSync.userId) void refreshGmailSyncState(false)
                  }}
                >
                  Gmail Sync
                </button>
                <button
                  type="button"
                  className={`pill-tab ${emailSyncTab === 'paste' ? 'active' : ''}`}
                  onClick={() => setEmailSyncTab('paste')}
                >
                  Manual Paste
                </button>
              </div>
            </div>

            {emailSyncTab === 'paste' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                    Paste text from any electric, water, gas, or phone bill email:
                  </span>
                  <button
                    type="button"
                    className="mini-ctrl-btn"
                    onClick={() => {
                      setRawBillEmailText(SAMPLE_UTILITY_EMAIL)
                      setEmailSyncMsg(null)
                    }}
                  >
                    Load $540 Sample Utility Email
                  </button>
                </div>
                <textarea
                  value={rawBillEmailText}
                  onChange={(e) => setRawBillEmailText(e.target.value)}
                  rows={5}
                  placeholder="Paste your bill notification email here (amount, past due, minimum payment, due date)..."
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    fontSize: '12.5px',
                    lineHeight: 1.45,
                    resize: 'vertical',
                  }}
                />

                {parsedEmailPreview && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-medium)',
                      background: 'rgba(255, 255, 255, 0.03)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ fontSize: '13px', fontWeight: 600 }}>
                          {parsedEmailPreview.billName}
                          <span style={{ fontSize: '11px', fontWeight: 400, color: 'var(--text-muted)', marginLeft: '8px' }}>
                            {parsedEmailPreview.category}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                          <span className="badge-delta accent tabular">
                            Total: {parsedEmailPreview.amount !== null ? formatUsdExact(parsedEmailPreview.amount) : 'Not found'}
                          </span>
                          {parsedEmailPreview.pastDueAmount !== null && parsedEmailPreview.pastDueAmount > 0 && (
                            <span className="badge-delta negative tabular">
                              Past Due: {formatUsdExact(parsedEmailPreview.pastDueAmount)}
                            </span>
                          )}
                          {parsedEmailPreview.minimumDue !== null && parsedEmailPreview.minimumDue > 0 && (
                            <span className="badge-delta amber tabular">
                              Min Due: {formatUsdExact(parsedEmailPreview.minimumDue)}
                            </span>
                          )}
                          {parsedEmailPreview.dueDate && (
                            <span className="badge-delta">
                              Due: {formatShortDueDate(parsedEmailPreview.dueDate)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <select
                          aria-label="Link email to bill"
                          value={emailTargetBillId}
                          onChange={(e) => setEmailTargetBillId(e.target.value)}
                          style={{
                            padding: '7px 9px',
                            borderRadius: '8px',
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-input)',
                            fontSize: '12px',
                          }}
                        >
                          <option value="auto">Auto-match or Create New</option>
                          <option value="new">Create New Variable Bill</option>
                          {state.bills.map((b) => (
                            <option key={b.id} value={b.id}>
                              Update: {b.name}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          className="os-btn os-btn-primary"
                          onClick={() => {
                            applyParsedBillToTracker({
                              ...parsedEmailPreview,
                              preferredBillId: emailTargetBillId,
                            })
                          }}
                        >
                          <Plus size={13} />
                          Apply to Bills
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {!cloudSync.userId ? (
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Sign into <strong>Cloud Sync</strong> in <strong>Settings</strong> first to generate your private Gmail webhook URL so incoming utility bills sync automatically across your PC &amp; phone.
                  </div>
                ) : (
                  <>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        saveWatchSenders()
                      }}
                      className="field-group"
                    >
                      <label htmlFor="bill-watch-senders">
                        Company Emails or Domains to Watch (no Gmail filter needed)
                      </label>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <input
                          id="bill-watch-senders"
                          value={watchSenderDraft}
                          onChange={(e) => setWatchSenderDraft(e.target.value)}
                          placeholder="Type email or domain (e.g. billing@electric.com, duke-energy.com)"
                          style={{ flex: 1, minWidth: 0 }}
                        />
                        <button
                          type="submit"
                          className="os-btn os-btn-primary"
                          style={{ height: '38px', padding: '0 14px', flexShrink: 0 }}
                        >
                          Save
                        </button>
                      </div>
                    </form>

                    {watchSenderList.length > 0 && (
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          Watching ({watchSenderList.length}):
                        </span>
                        {watchSenderList.map((senderItem) => {
                          const atIdx = senderItem.indexOf('@')
                          const domainPart = atIdx !== -1 ? senderItem.slice(atIdx + 1).trim() : ''
                          const domainAlreadyWatched =
                            Boolean(domainPart) &&
                            watchSenderList.some(
                              (s) => s.toLowerCase() === domainPart.toLowerCase()
                            )
                          return (
                            <span
                              key={senderItem}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                padding: '4px 8px',
                                borderRadius: '999px',
                                background: 'rgba(16, 185, 129, 0.12)',
                                border: '1px solid rgba(16, 185, 129, 0.35)',
                                color: 'var(--emerald)',
                                fontSize: '11.5px',
                                fontWeight: 550,
                              }}
                            >
                              {senderItem}
                              {domainPart && !domainAlreadyWatched && (
                                <button
                                  type="button"
                                  title={`Replace with @${domainPart} so every email from that company is matched cleanly`}
                                  onClick={() => broadenWatchSender(senderItem, domainPart)}
                                  style={{
                                    background: 'rgba(255, 255, 255, 0.08)',
                                    border: '1px solid rgba(16, 185, 129, 0.35)',
                                    borderRadius: '999px',
                                    color: 'inherit',
                                    cursor: 'pointer',
                                    fontSize: '10px',
                                    padding: '1px 6px',
                                  }}
                                >
                                  Use @{domainPart}
                                </button>
                              )}
                              <button
                                type="button"
                                aria-label={`Remove ${senderItem}`}
                                onClick={() => removeWatchSender(senderItem)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'inherit',
                                  cursor: 'pointer',
                                  padding: 0,
                                }}
                              >
                                <X size={12} />
                              </button>
                            </span>
                          )
                        })}
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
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
                          checked={autoApplyBills}
                          onChange={(e) => updateSettings({ billAutoApply: e.target.checked })}
                          style={{ accentColor: 'var(--accent)' }}
                        />
                        Auto-update matching bills automatically on Finances
                      </label>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {!ingestToken ? (
                          <button
                            type="button"
                            className="os-btn os-btn-primary"
                            disabled={ingestBusy}
                            onClick={() => void refreshGmailSyncState(true)}
                          >
                            Connect Gmail Sync
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="os-btn os-btn-primary"
                              style={{ height: '30px', padding: '0 11px', fontSize: '12px' }}
                              onClick={() => {
                                const effectiveSenders = watchSenderDraft.trim()
                                  ? saveWatchSenders(watchSenderDraft)
                                  : watchSenderList
                                if (effectiveSenders.length === 0) {
                                  setEmailSyncMsg(
                                    'Add and Save at least one company email or domain above before copying the script.'
                                  )
                                  return
                                }
                                const snippet = buildAppsScriptSnippet(effectiveSenders, webhookUrl)
                                const ok = copyHelperText('script', snippet)
                                setEmailSyncMsg(
                                  ok
                                    ? `Copied Gmail Script for ${effectiveSenders.join(', ')}. Now paste over everything in script.google.com → Save → Run.`
                                    : 'Click "Show Script" below and copy it manually.'
                                )
                              }}
                            >
                              <Copy size={11} />
                              {copiedLabel === 'script' ? 'Copied Script!' : 'Copy Gmail Script'}
                            </button>
                            <button
                              type="button"
                              className="mini-ctrl-btn"
                              disabled={ingestBusy}
                              onClick={() => void refreshGmailSyncState(false, true)}
                            >
                              <RefreshCw size={11} />
                              {ingestBusy ? 'Checking...' : 'Check Now'}
                            </button>
                            <button
                              type="button"
                              className="mini-ctrl-btn"
                              onClick={() => setShowScriptPreview((prev) => !prev)}
                            >
                              {showScriptPreview ? 'Hide Script' : 'Show Script'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {emailSyncMsg && (
                      <div
                        style={{
                          padding: '8px 11px',
                          borderRadius: '8px',
                          border: '1px solid rgba(16, 185, 129, 0.3)',
                          background: 'rgba(16, 185, 129, 0.08)',
                          fontSize: '12px',
                          color: 'var(--emerald)',
                          lineHeight: 1.45,
                        }}
                      >
                        {emailSyncMsg}
                      </div>
                    )}

                    {showScriptPreview && ingestToken && watchSenderList.length > 0 && (
                      <textarea
                        readOnly
                        rows={7}
                        onClick={(e) => (e.target as HTMLTextAreaElement).select()}
                        value={buildAppsScriptSnippet(watchSenderList, webhookUrl)}
                        style={{
                          width: '100%',
                          padding: '9px 11px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-input)',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '11px',
                          lineHeight: 1.4,
                        }}
                      />
                    )}

                    {pendingInboxEmails.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--accent-bright)' }}>
                          NEEDS REVIEW / BALANCE ({pendingInboxEmails.length})
                        </div>
                        {pendingInboxEmails.map((ev) => {
                          const needsManualAmount = ev.amount === null || ev.amount <= 0
                          const draftVal = pendingAmountDrafts[ev.id] ?? ''
                          return (
                            <div
                              key={ev.id}
                              className="os-subcard"
                              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}
                            >
                              <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                                <div style={{ fontSize: '13px', fontWeight: 550 }}>
                                  {ev.billName} · {ev.amount !== null ? formatUsdExact(ev.amount) : 'No dollar figure inside email'}
                                </div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                                  {ev.subject || ev.sender}
                                  {ev.pastDueAmount ? ` · Past Due ${formatUsdExact(ev.pastDueAmount)}` : ''}
                                  {ev.dueDate ? ` · Due ${formatShortDueDate(ev.dueDate)}` : ''}
                                </div>
                              </div>
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                                {needsManualAmount && (
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder="$ Amount"
                                    aria-label={`Enter bill amount for ${ev.billName}`}
                                    value={draftVal}
                                    onChange={(e) =>
                                      setPendingAmountDrafts((prev) => ({ ...prev, [ev.id]: e.target.value }))
                                    }
                                    style={{
                                      width: '92px',
                                      height: '30px',
                                      padding: '0 8px',
                                      borderRadius: '7px',
                                      border: '1px solid var(--border-subtle)',
                                      background: 'var(--bg-input)',
                                      fontSize: '12px',
                                    }}
                                  />
                                )}
                                <button
                                  type="button"
                                  className="os-btn os-btn-primary"
                                  style={{ height: '30px', padding: '0 11px' }}
                                  onClick={async () => {
                                    const enteredAmount = draftVal ? Number(draftVal) : null
                                    const resolvedAmount =
                                      ev.amount !== null && ev.amount > 0
                                        ? ev.amount
                                        : enteredAmount && !Number.isNaN(enteredAmount) && enteredAmount > 0
                                          ? enteredAmount
                                          : null
                                    if (resolvedAmount === null) {
                                      setEmailSyncMsg('Enter the bill dollar amount before clicking Apply.')
                                      return
                                    }
                                    applyParsedBillToTracker({ ...ev, amount: resolvedAmount })
                                    const client = getSupabaseClient()
                                    if (client) {
                                      await markBillInboxEventStatus(client, ev.id, 'applied')
                                      setPendingInboxEmails((prev) => prev.filter((p) => p.id !== ev.id))
                                    }
                                  }}
                                >
                                  Apply
                                </button>
                                <button
                                  type="button"
                                  className="os-btn os-btn-ghost"
                                  style={{ height: '30px', padding: '0 9px' }}
                                  onClick={async () => {
                                    const client = getSupabaseClient()
                                    if (client) {
                                      await markBillInboxEventStatus(client, ev.id, 'dismissed')
                                      setPendingInboxEmails((prev) => prev.filter((p) => p.id !== ev.id))
                                    }
                                  }}
                                >
                                  Dismiss
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {recentInboxEmails.length > 0 && pendingInboxEmails.length === 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-muted)' }}>
                          RECENT SYNCED FROM GMAIL ({recentInboxEmails.length})
                        </div>
                        {recentInboxEmails.slice(0, 5).map((ev) => (
                          <div
                            key={ev.id}
                            className="os-subcard"
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}
                          >
                            <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                              <div style={{ fontSize: '12.5px', fontWeight: 550 }}>
                                {ev.billName} · {ev.amount !== null ? formatUsdExact(ev.amount) : 'No dollar figure'}
                              </div>
                              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                                {ev.subject || ev.sender}
                                {ev.pastDueAmount ? ` · Past Due ${formatUsdExact(ev.pastDueAmount)}` : ''}
                                {ev.dueDate ? ` · Due ${formatShortDueDate(ev.dueDate)}` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="mini-ctrl-btn"
                              onClick={() => applyParsedBillToTracker(ev)}
                            >
                              Re-apply
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                      <strong>Quick setup:</strong> Type a company domain like <code>pse.com</code> → click <strong>Save</strong> → click <strong>Copy Gmail Script</strong> → paste over everything in <code>script.google.com</code> → <strong>Save</strong> → <strong>Run</strong> once.
                    </div>
                  </>
                )}
              </div>
            )}

            {emailSyncTab === 'paste' && emailSyncMsg && (
              <div style={{ fontSize: '12px', color: 'var(--emerald)' }}>{emailSyncMsg}</div>
            )}
          </div>
        )}

        <form
          onSubmit={handleAddBill}
          className="os-subcard"
          style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}
        >
          <div className="bill-form-grid">
            <input
              value={billName}
              onChange={(e) => setBillName(e.target.value)}
              placeholder="Bill name (e.g., Rent)"
              required
              style={{
                minWidth: 0,
                padding: '9px 11px',
                borderRadius: '9px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-input)',
                fontSize: '12.5px',
              }}
            />

            {billCategory === 'Other' ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                <input
                  value={customBillCategory}
                  onChange={(e) => setCustomBillCategory(e.target.value)}
                  placeholder="Type category..."
                  aria-label="Custom bill category"
                  autoFocus
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: '9px 8px',
                    borderRadius: '9px',
                    border: '1px solid var(--border-accent)',
                    background: 'var(--bg-input)',
                    fontSize: '12px',
                    outline: 'none',
                  }}
                />
                <button
                  type="button"
                  className="os-icon-btn"
                  style={{ width: '28px', height: '28px', flexShrink: 0 }}
                  onClick={() => {
                    setBillCategory('Rent / Housing')
                    setCustomBillCategory('')
                  }}
                  title="Back to bill categories"
                >
                  <X size={12} />
                </button>
              </div>
            ) : (
              <select
                value={billCategory}
                onChange={(e) => setBillCategory(e.target.value)}
                aria-label="Bill category"
                style={{
                  minWidth: 0,
                  padding: '9px 8px',
                  borderRadius: '9px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-input)',
                  fontSize: '12px',
                }}
              >
                {BILL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}

            <NumberInput
              ariaLabel="Bill amount"
              min={0}
              step="0.01"
              value={billAmount}
              onValueChange={setBillAmount}
              placeholder={billVariableAmount ? 'Est. $' : 'Amount $'}
              required
            />

            <input
              ref={billDateRef}
              type="date"
              value={billDueDate}
              onChange={(e) => setBillDueDate(e.target.value)}
              onClick={() => {
                try {
                  billDateRef.current?.showPicker?.()
                } catch {
                  // Ignore if already open
                }
              }}
              aria-label="Bill due date"
              style={{
                minWidth: 0,
                padding: '9px 8px',
                borderRadius: '9px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-input)',
                fontSize: '12px',
              }}
            />

            <select
              value={billFrequency}
              onChange={(e) => {
                const nextFreq = e.target.value as BillItem['frequency']
                setBillFrequency(nextFreq)
                setBillRecurring(nextFreq !== 'One-Time')
              }}
              aria-label="Bill frequency"
              style={{
                minWidth: 0,
                padding: '9px 8px',
                borderRadius: '9px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-input)',
                fontSize: '12px',
              }}
            >
              <option value="Monthly">Monthly</option>
              <option value="Weekly">Weekly</option>
              <option value="Yearly">Yearly</option>
              <option value="One-Time">One-Time</option>
            </select>

            <button type="submit" className="os-btn os-btn-primary">
              <Plus size={14} />
              Add Bill
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap' }}>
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
                checked={billRecurring}
                onChange={(e) => {
                  const checked = e.target.checked
                  setBillRecurring(checked)
                  if (!checked) setBillFrequency('One-Time')
                  else if (billFrequency === 'One-Time') setBillFrequency('Monthly')
                }}
                style={{ accentColor: 'var(--accent)' }}
              />
              Recurring bill
            </label>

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
                checked={billAutopay}
                onChange={(e) => setBillAutopay(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              Autopay enabled
            </label>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                fontSize: '12px',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
              }}
              title="Enable for utilities like electric or water whose dollar total changes each month"
            >
              <input
                type="checkbox"
                checked={billVariableAmount}
                onChange={(e) => setBillVariableAmount(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              Variable monthly amount
            </label>
          </div>
        </form>

        {sortedBills.length === 0 ? (
          <div
            className="os-subcard"
            style={{ borderStyle: 'dashed', color: 'var(--text-muted)', fontSize: '12.5px' }}
          >
            No bills added yet. Add rent, utilities, or subscriptions above and they will appear here and on your Calendar.
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))',
              gap: '10px',
            }}
          >
            {sortedBills.map((bill) => {
              const isRecurring = bill.isRecurring ?? bill.frequency !== 'One-Time'
              const cycle = getBillCycleStatus(bill, nowDate)
              const activeAmount = getBillAmountForMonth(bill, currentMonthKey)
              const isEditingAmount = editingBillId === bill.id
              const toneClass =
                cycle.statusTone === 'paid'
                  ? 'positive'
                  : cycle.statusTone === 'overdue'
                    ? 'negative'
                    : cycle.statusTone === 'due-soon'
                      ? 'amber'
                      : ''
              return (
              <div
                key={bill.id}
                className="os-subcard"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <span className="os-icon-tile" style={{ width: '32px', height: '32px' }}>
                      <Receipt size={14} />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '13.5px', fontWeight: 500, color: 'var(--text-primary)' }}>
                        {bill.name}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {bill.category} · {isRecurring ? `Recurring (${bill.frequency})` : 'One-Time'}
                        {bill.isVariableAmount ? ' · Variable' : ''}
                        {bill.autopay ? ' · Autopay' : ''}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      className="mini-ctrl-btn tabular"
                      title={
                        bill.isVariableAmount
                          ? 'Update this month’s statement amount'
                          : 'Edit bill amount'
                      }
                      style={{ fontSize: '13.5px', fontWeight: 550, color: 'var(--text-primary)' }}
                      onClick={() => {
                        setEditingBillId(bill.id)
                        setEditingBillId(bill.id)
                        setEditBillAmountInput(String(activeAmount))
                        setEditBillPastDueInput(bill.pastDueAmount ? String(bill.pastDueAmount) : '')
                        setEditBillMinDueInput(bill.minimumDue ? String(bill.minimumDue) : '')
                      }}
                    >
                      {formatUsdExact(activeAmount)}
                      <Pencil size={11} style={{ opacity: 0.6 }} />
                    </button>
                    <ActionMenu
                      ariaLabel="Bill actions"
                      items={[
                        {
                          label: cycle.paid ? 'Mark unpaid for month' : 'Mark paid for month',
                          icon: <Check size={13} />,
                          onClick: () => toggleBillPaid(bill.id),
                        },
                        {
                          label: 'Log partial payment',
                          icon: <Wallet size={13} />,
                          onClick: () => {
                            setPayingBillId(bill.id)
                            const suggested =
                              cycle.minimumDue > 0
                                ? Math.min(cycle.minimumDue, cycle.remainingAmount)
                                : cycle.remainingAmount
                            setPartialPayInput(String(suggested || activeAmount))
                          },
                        },
                        {
                          label: bill.isVariableAmount ? 'Update month statement $' : 'Edit amount',
                          icon: <Pencil size={13} />,
                          onClick: () => {
                            setEditingBillId(bill.id)
                            setEditBillAmountInput(String(activeAmount))
                            setEditBillPastDueInput(bill.pastDueAmount ? String(bill.pastDueAmount) : '')
                            setEditBillMinDueInput(bill.minimumDue ? String(bill.minimumDue) : '')
                          },
                        },
                        {
                          label: bill.isVariableAmount ? 'Set as fixed amount' : 'Mark as variable monthly',
                          onClick: () =>
                            updateBill(bill.id, { isVariableAmount: !bill.isVariableAmount }),
                        },
                        {
                          label: isRecurring ? 'Set as one-time' : 'Mark as recurring',
                          onClick: () =>
                            updateBill(bill.id, {
                              isRecurring: !isRecurring,
                              frequency: !isRecurring
                                ? bill.frequency === 'One-Time'
                                  ? 'Monthly'
                                  : bill.frequency
                                : 'One-Time',
                            }),
                        },
                        {
                          label: bill.autopay ? 'Disable autopay' : 'Enable autopay',
                          onClick: () => updateBill(bill.id, { autopay: !bill.autopay }),
                        },
                        {
                          label: 'Delete bill',
                          icon: <Trash2 size={13} />,
                          danger: true,
                          onClick: () => deleteBill(bill.id),
                        },
                      ]}
                    />
                  </div>
                </div>

                {((cycle.pastDueAmount > 0 && !cycle.paid) || (cycle.minimumDue > 0 && !cycle.paid)) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    {cycle.pastDueAmount > 0 && (
                      <span className="badge-delta negative tabular">
                        Past due {formatUsdExact(cycle.pastDueAmount)}
                      </span>
                    )}
                    {cycle.minimumDue > 0 && (
                      <span className="badge-delta tabular">
                        Min due {formatUsdExact(cycle.minimumDue)}
                      </span>
                    )}
                  </div>
                )}

                {cycle.paidAmount > 0 && !cycle.paid && activeAmount > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-secondary)' }}>
                      <span>Paid: {formatUsdExact(cycle.paidAmount)}</span>
                      <span>Remaining: <strong style={{ color: 'var(--text-primary)' }}>{formatUsdExact(cycle.remainingAmount)}</strong></span>
                    </div>
                    <div className="progress-track" style={{ height: '5px' }}>
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.min(100, Math.round((cycle.paidAmount / activeAmount) * 100))}%`,
                          background: 'var(--emerald)',
                        }}
                      />
                    </div>
                  </div>
                )}

                {isEditingAmount && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      const parsed = Number(editBillAmountInput)
                      const parsedPast = editBillPastDueInput.trim() ? Number(editBillPastDueInput) : 0
                      const parsedMin = editBillMinDueInput.trim() ? Number(editBillMinDueInput) : 0
                      if (!Number.isNaN(parsed) && parsed >= 0) {
                        if (bill.isVariableAmount) {
                          setBillAmountForMonth(bill.id, currentMonthKey, parsed)
                        } else {
                          updateBill(bill.id, { amount: parsed })
                        }
                        updateBill(bill.id, {
                          pastDueAmount: !Number.isNaN(parsedPast) && parsedPast > 0 ? parsedPast : undefined,
                          minimumDue: !Number.isNaN(parsedMin) && parsedMin > 0 ? parsedMin : undefined,
                        })
                      }
                      setEditingBillId(null)
                    }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      padding: '9px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-subtle)',
                      background: 'rgba(255, 255, 255, 0.025)',
                    }}
                  >
                    <div className="field-row-2" style={{ gap: '6px' }}>
                      <NumberInput
                        ariaLabel={`Update ${bill.name} amount`}
                        min={0}
                        step="0.01"
                        value={editBillAmountInput}
                        onValueChange={setEditBillAmountInput}
                        placeholder="Total balance $"
                      />
                      <NumberInput
                        ariaLabel={`Update ${bill.name} past due`}
                        min={0}
                        step="0.01"
                        value={editBillPastDueInput}
                        onValueChange={setEditBillPastDueInput}
                        placeholder="Past due $ (optional)"
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: '110px' }}>
                        <NumberInput
                          ariaLabel={`Update ${bill.name} minimum due`}
                          min={0}
                          step="0.01"
                          value={editBillMinDueInput}
                          onValueChange={setEditBillMinDueInput}
                          placeholder="Min due $ (optional)"
                        />
                      </div>
                      <button
                        type="submit"
                        className="os-btn os-btn-primary"
                        style={{ height: '32px', padding: '0 12px' }}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="os-btn os-btn-ghost"
                        style={{ height: '32px', padding: '0 10px' }}
                        onClick={() => setEditingBillId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {payingBillId === bill.id && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      const payAmt = Number(partialPayInput)
                      if (!Number.isNaN(payAmt) && payAmt > 0) {
                        logBillPayment(bill.id, payAmt, currentMonthKey)
                      }
                      setPayingBillId(null)
                      setPartialPayInput('')
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      flexWrap: 'wrap',
                      padding: '8px',
                      borderRadius: '10px',
                      border: '1px solid rgba(52, 211, 153, 0.25)',
                      background: 'rgba(52, 211, 153, 0.05)',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: '110px' }}>
                      <NumberInput
                        ariaLabel={`Partial payment for ${bill.name}`}
                        min={0.01}
                        step="0.01"
                        value={partialPayInput}
                        onValueChange={setPartialPayInput}
                        placeholder="Payment $"
                      />
                    </div>
                    <button
                      type="submit"
                      className="os-btn os-btn-primary"
                      style={{ height: '32px', padding: '0 12px' }}
                    >
                      Apply Payment
                    </button>
                    <button
                      type="button"
                      className="os-btn os-btn-ghost"
                      style={{ height: '32px', padding: '0 9px' }}
                      onClick={() => setPayingBillId(null)}
                    >
                      Cancel
                    </button>
                  </form>
                )}

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    flexWrap: 'wrap',
                    paddingTop: '8px',
                    borderTop: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className={`badge-delta ${toneClass}`}>
                      {cycle.statusLabel}
                    </span>
                    <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                      {cycle.paid && cycle.nextDueLabel ? (
                        <>
                          Next: <strong style={{ color: 'var(--text-primary)' }}>{cycle.nextDueLabel}</strong>
                        </>
                      ) : (
                        <>
                          Due: <strong style={{ color: 'var(--text-primary)' }}>{cycle.currentDueLabel}</strong>
                        </>
                      )}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    {!cycle.paid && activeAmount > 0 && (
                      <button
                        type="button"
                        className="mini-ctrl-btn"
                        title="Log a partial payment toward this balance"
                        onClick={() => {
                          if (payingBillId === bill.id) {
                            setPayingBillId(null)
                          } else {
                            setPayingBillId(bill.id)
                            const suggested =
                              cycle.minimumDue > 0
                                ? Math.min(cycle.minimumDue, cycle.remainingAmount)
                                : cycle.remainingAmount
                            setPartialPayInput(String(suggested || activeAmount))
                          }
                        }}
                      >
                        Pay $
                      </button>
                    )}
                    <button
                      type="button"
                      className={`mini-ctrl-btn ${cycle.paid ? 'active' : ''}`}
                      onClick={() => toggleBillPaid(bill.id)}
                      title={cycle.paid ? 'Mark unpaid' : 'Mark paid for current month'}
                      style={
                        cycle.paid
                          ? {
                              color: '#6ee7b7',
                              borderColor: 'rgba(52, 211, 153, 0.35)',
                              background: 'rgba(52, 211, 153, 0.12)',
                            }
                          : undefined
                      }
                    >
                      <Check size={11} />
                      {cycle.paid ? 'Paid' : 'Mark Paid'}
                    </button>
                    <input
                      type="date"
                      aria-label={`${bill.name} due date`}
                      value={bill.dueDate}
                      onChange={(e) => updateBill(bill.id, { dueDate: e.target.value })}
                      onClick={(e) => {
                        try {
                          e.currentTarget.showPicker?.()
                        } catch {
                          // Ignore
                        }
                      }}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '7px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-input)',
                        fontSize: '11px',
                      }}
                    />
                  </div>
                </div>
              </div>
              )
            })}
          </div>
        )}
      </article>

      <article className="os-panel" style={{ marginTop: '16px' }}>
        <div className="os-panel-header">
          <div>
            <h2 className="os-panel-title">Account Activity & Purchase Tracker</h2>
            <p className="os-panel-subtitle">
              Select an account to view and log money going in and out separately
            </p>
          </div>
          <span className="os-icon-tile">
            <Receipt size={16} />
          </span>
        </div>

        {!activeAccount ? (
          <div
            className="os-subcard"
            style={{ borderStyle: 'dashed', color: 'var(--text-muted)', fontSize: '12.5px' }}
          >
            Add an account above first, then click it here to log purchases and deposits for that specific account.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Account Switcher Tabs */}
            <div className="pill-tabs" role="tablist" aria-label="Select bank account ledger">
              {state.accounts.map((acc) => {
                const isSelected = acc.id === activeAccount.id
                return (
                  <button
                    key={acc.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`pill-tab ${isSelected ? 'active' : ''}`}
                    style={{
                      height: '34px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      borderColor: isSelected ? 'var(--border-accent)' : 'var(--border-subtle)',
                      background: isSelected ? 'var(--accent-soft)' : undefined,
                    }}
                    onClick={() => setSelectedAccountId(acc.id)}
                  >
                    <span>{acc.name}</span>
                    {acc.accountLastFour && (
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '10px',
                          color: 'var(--text-muted)',
                        }}
                      >
                        •••• {acc.accountLastFour}
                      </span>
                    )}
                    <span
                      className="tabular"
                      style={{ fontSize: '11.5px', color: 'var(--accent-bright)' }}
                    >
                      {formatUsdExact(acc.balance)}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Per-Account Summary Strip */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: '10px',
              }}
            >
              <div className="os-subcard">
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  {activeAccount.name} Balance
                </div>
                <div className="tabular" style={{ fontSize: '20px', marginTop: '4px' }}>
                  {formatUsdExact(activeAccount.balance)}
                </div>
              </div>
              <div className="os-subcard">
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Money In</div>
                <div
                  className="tabular"
                  style={{ fontSize: '20px', marginTop: '4px', color: 'var(--emerald)' }}
                >
                  +{formatUsdExact(totalIn)}
                </div>
              </div>
              <div className="os-subcard">
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Money Out</div>
                <div
                  className="tabular"
                  style={{ fontSize: '20px', marginTop: '4px', color: 'var(--rose)' }}
                >
                  -{formatUsdExact(totalOut)}
                </div>
              </div>
              <div className="os-subcard">
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Net Flow</div>
                <div
                  className="tabular"
                  style={{
                    fontSize: '20px',
                    marginTop: '4px',
                    color: netFlow >= 0 ? 'var(--text-primary)' : 'var(--rose)',
                  }}
                >
                  {netFlow >= 0 ? '+' : ''}
                  {formatUsdExact(netFlow)}
                </div>
              </div>
            </div>

            {/* Add Purchase / Deposit Form */}
            <form
              onSubmit={handleAddTransaction}
              className="os-subcard"
              style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                }}
              >
                <div className="pill-tabs">
                  <button
                    type="button"
                    className={`pill-tab ${txDirection === 'out' ? 'active' : ''}`}
                    style={{
                      borderColor:
                        txDirection === 'out' ? 'rgba(248, 113, 113, 0.45)' : undefined,
                      color: txDirection === 'out' ? 'var(--rose)' : undefined,
                    }}
                    onClick={() => {
                      setTxDirection('out')
                      if (txCategory === 'Income / Deposit') setTxCategory('Food & Dining')
                    }}
                  >
                    Money Out (Purchase / Bill)
                  </button>
                  <button
                    type="button"
                    className={`pill-tab ${txDirection === 'in' ? 'active' : ''}`}
                    style={{
                      borderColor:
                        txDirection === 'in' ? 'rgba(74, 222, 128, 0.45)' : undefined,
                      color: txDirection === 'in' ? 'var(--emerald)' : undefined,
                    }}
                    onClick={() => {
                      setTxDirection('in')
                      setTxCategory('Income / Deposit')
                    }}
                  >
                    Money In (Deposit / Pay)
                  </button>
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
                    checked={txSyncBalance}
                    onChange={(e) => setTxSyncBalance(e.target.checked)}
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  Auto-update account balance
                </label>
              </div>

              <div className="tx-form-grid">
                <input
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  placeholder={
                    txDirection === 'out'
                      ? 'Purchase / merchant (e.g., Shell Gas, Target)'
                      : 'Source (e.g., Paycheck, Refund, Transfer)'
                  }
                  required
                  style={{
                    minWidth: 0,
                    padding: '9px 11px',
                    borderRadius: '9px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    fontSize: '12.5px',
                  }}
                />
                <NumberInput
                  ariaLabel="Transaction amount"
                  min={0.01}
                  step="0.01"
                  value={txAmount}
                  onValueChange={setTxAmount}
                  placeholder="Amount $"
                  required
                />
                {txCategory === 'Other' ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                    <input
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="Type category..."
                      aria-label="Custom category"
                      autoFocus
                      style={{
                        flex: 1,
                        minWidth: 0,
                        padding: '9px 8px',
                        borderRadius: '9px',
                        border: '1px solid var(--border-accent)',
                        background: 'var(--bg-input)',
                        fontSize: '12px',
                        outline: 'none',
                      }}
                    />
                    <button
                      type="button"
                      className="os-icon-btn"
                      style={{ width: '28px', height: '28px', flexShrink: 0 }}
                      onClick={() => {
                        setTxCategory('Food & Dining')
                        setCustomCategory('')
                      }}
                      title="Back to category list"
                      aria-label="Back to category list"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ) : (
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    aria-label="Transaction category"
                    style={{
                      minWidth: 0,
                      padding: '9px 8px',
                      borderRadius: '9px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-input)',
                      fontSize: '12px',
                    }}
                  >
                    {TX_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  ref={dateInputRef}
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  onClick={() => {
                    try {
                      dateInputRef.current?.showPicker?.()
                    } catch {
                      // Ignore if picker is already open or unsupported
                    }
                  }}
                  aria-label="Transaction date"
                  style={{
                    minWidth: 0,
                    padding: '9px 8px',
                    borderRadius: '9px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                />
                <input
                  value={txNote}
                  onChange={(e) => setTxNote(e.target.value)}
                  placeholder="Note (optional)"
                  style={{
                    minWidth: 0,
                    padding: '9px 10px',
                    borderRadius: '9px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    fontSize: '12px',
                  }}
                />
                <button type="submit" className="os-btn os-btn-primary">
                  <Plus size={14} />
                  Log
                </button>
              </div>
            </form>

            {/* Filter + Ledger List */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <div className="pill-tabs">
                <button
                  type="button"
                  className={`pill-tab ${txFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setTxFilter('all')}
                >
                  All ({accountTransactions.length})
                </button>
                <button
                  type="button"
                  className={`pill-tab ${txFilter === 'out' ? 'active' : ''}`}
                  onClick={() => setTxFilter('out')}
                >
                  Money Out
                </button>
                <button
                  type="button"
                  className={`pill-tab ${txFilter === 'in' ? 'active' : ''}`}
                  onClick={() => setTxFilter('in')}
                >
                  Money In
                </button>
              </div>

              <input
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Filter by merchant or category..."
                style={{
                  width: '240px',
                  height: '32px',
                  padding: '0 12px',
                  borderRadius: '999px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-input)',
                  fontSize: '12px',
                  outline: 'none',
                }}
              />
            </div>

            {filteredTransactions.length === 0 ? (
              <div
                className="os-subcard"
                style={{ borderStyle: 'dashed', color: 'var(--text-muted)', fontSize: '12.5px' }}
              >
                No transactions logged for {activeAccount.name} yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {filteredTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="os-subcard"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '11px 14px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0 }}>
                      <span
                        className="os-icon-tile"
                        style={{
                          width: '30px',
                          height: '30px',
                          color: tx.direction === 'in' ? 'var(--emerald)' : 'var(--rose)',
                          borderColor:
                            tx.direction === 'in'
                              ? 'rgba(74, 222, 128, 0.3)'
                              : 'rgba(248, 113, 113, 0.3)',
                          background:
                            tx.direction === 'in' ? 'var(--emerald-soft)' : 'var(--rose-soft)',
                        }}
                      >
                        {tx.direction === 'in' ? (
                          <ArrowDownLeft size={14} />
                        ) : (
                          <ArrowUpRight size={14} />
                        )}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '13.5px', fontWeight: 500 }}>{tx.description}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          <span>{tx.date}</span> · <span>{tx.category}</span>
                          {tx.note ? ` · ${tx.note}` : ''}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                      <span
                        className="tabular"
                        style={{
                          fontSize: '14px',
                          fontWeight: 500,
                          color: tx.direction === 'in' ? 'var(--emerald)' : 'var(--text-primary)',
                        }}
                      >
                        {tx.direction === 'in' ? '+' : '-'}
                        {formatUsdExact(tx.amount)}
                      </span>
                      <ActionMenu
                        ariaLabel="Transaction actions"
                        items={[
                          {
                            label: 'Edit entry',
                            icon: <Pencil size={13} />,
                            onClick: () => openEditTx(tx),
                          },
                          {
                            label: 'Delete entry',
                            icon: <Trash2 size={13} />,
                            danger: true,
                            onClick: () => deleteTransaction(tx.id),
                          },
                        ]}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </article>

      {editingTx && (
        <div className="modal-backdrop" onClick={() => setEditingTx(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="os-panel-header" style={{ marginBottom: '14px' }}>
              <div>
                <h3 className="os-panel-title">Edit Transaction</h3>
                <p className="os-panel-subtitle">
                  {editingTx.appliedToBalance
                    ? 'Account balance will adjust automatically'
                    : 'Manual ledger entry'}
                </p>
              </div>
              <button
                type="button"
                className="os-icon-btn"
                onClick={() => setEditingTx(null)}
              >
                <X size={15} />
              </button>
            </div>

            <form className="form-stack" onSubmit={handleSaveEditTx}>
              <div className="pill-tabs">
                <button
                  type="button"
                  className={`pill-tab ${editTxDir === 'out' ? 'active' : ''}`}
                  style={{
                    borderColor:
                      editTxDir === 'out' ? 'rgba(248, 113, 113, 0.45)' : undefined,
                    color: editTxDir === 'out' ? 'var(--rose)' : undefined,
                  }}
                  onClick={() => setEditTxDir('out')}
                >
                  Money Out
                </button>
                <button
                  type="button"
                  className={`pill-tab ${editTxDir === 'in' ? 'active' : ''}`}
                  style={{
                    borderColor:
                      editTxDir === 'in' ? 'rgba(74, 222, 128, 0.45)' : undefined,
                    color: editTxDir === 'in' ? 'var(--emerald)' : undefined,
                  }}
                  onClick={() => setEditTxDir('in')}
                >
                  Money In
                </button>
              </div>

              <div className="field-group">
                <label htmlFor="edit-tx-desc">Description</label>
                <input
                  id="edit-tx-desc"
                  value={editTxDesc}
                  onChange={(e) => setEditTxDesc(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="edit-tx-amount">Amount ($)</label>
                  <NumberInput
                    id="edit-tx-amount"
                    min={0.01}
                    step="0.01"
                    value={editTxAmount}
                    onValueChange={setEditTxAmount}
                    required
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="edit-tx-date">Date</label>
                  <input
                    ref={editDateRef}
                    id="edit-tx-date"
                    type="date"
                    value={editTxDate}
                    onChange={(e) => setEditTxDate(e.target.value)}
                    onClick={() => {
                      try {
                        editDateRef.current?.showPicker?.()
                      } catch {
                        // Ignore
                      }
                    }}
                  />
                </div>
              </div>

              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="edit-tx-cat">Category</label>
                  {editTxCategory === 'Other' ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <input
                        id="edit-tx-cat"
                        value={editCustomCat}
                        onChange={(e) => setEditCustomCat(e.target.value)}
                        placeholder="Type category..."
                      />
                      <button
                        type="button"
                        className="os-icon-btn"
                        style={{ width: '32px', height: '32px', flexShrink: 0 }}
                        onClick={() => {
                          setEditTxCategory('Food & Dining')
                          setEditCustomCat('')
                        }}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <select
                      id="edit-tx-cat"
                      value={editTxCategory}
                      onChange={(e) => setEditTxCategory(e.target.value)}
                    >
                      {TX_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="field-group">
                  <label htmlFor="edit-tx-note">Note (optional)</label>
                  <input
                    id="edit-tx-note"
                    value={editTxNote}
                    onChange={(e) => setEditTxNote(e.target.value)}
                    placeholder="Optional note..."
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button
                  type="button"
                  className="os-btn os-btn-ghost"
                  onClick={() => setEditingTx(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="os-btn os-btn-primary">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}

export function CalendarPage() {
  const {
    state,
    setActiveSection,
    addResponsibility,
    togglePriority,
    addPriority,
    deletePriority,
    deleteResponsibility,
  } = useJarvis()

  const today = new Date()
  const todayIso = toIsoDate(today.getFullYear(), today.getMonth(), today.getDate())
  const todayWeekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  todayWeekStart.setDate(todayWeekStart.getDate() - todayWeekStart.getDay())
  const todayWeekStartIso = toIsoDate(
    todayWeekStart.getFullYear(),
    todayWeekStart.getMonth(),
    todayWeekStart.getDate()
  )

  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [viewWeekStartIso, setViewWeekStartIso] = useState(todayWeekStartIso)
  const [selectedIso, setSelectedIso] = useState<string | null>(null)
  const [calendarView, setCalendarView] = useState<'month' | 'week'>('month')
  const focusedIso = selectedIso ?? todayIso

  const [big3Draft, setBig3Draft] = useState('')
  const [big3Domain, setBig3Domain] = useState<PriorityItem['domain']>('Project')

  const [title, setTitle] = useState('')
  const [type, setType] = useState<ResponsibilityItem['type']>('appointment')
  const [entryDate, setEntryDate] = useState(todayIso)
  const [entryTime, setEntryTime] = useState('')
  const [timeOrAmount, setTimeOrAmount] = useState('')
  const [isMajor, setIsMajor] = useState(false)
  const entryDateRef = useRef<HTMLInputElement>(null)
  const entryTimeRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!selectedIso) return
    function handleOutsideMouseDown(e: MouseEvent) {
      const target = e.target as HTMLElement | null
      if (!target) return
      if (target.closest('[data-cal-keep="true"], .os-action-menu')) return
      setSelectedIso(null)
      setEntryDate(todayIso)
    }
    document.addEventListener('mousedown', handleOutsideMouseDown)
    return () => document.removeEventListener('mousedown', handleOutsideMouseDown)
  }, [selectedIso, todayIso])

  const monthTitle = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(viewYear, viewMonth, 1))

  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay()
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()

  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const leadingEmptyDays = Array.from({ length: firstDayOfWeek }, (_, i) => i)
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1)

  const [selY, selM, selD] = focusedIso.split('-').map(Number)
  const selectedDateObj = new Date(selY || today.getFullYear(), (selM || 1) - 1, selD || 1)

  // Compute the 7 days of the visible week independently of selectedIso
  const [wkY, wkM, wkD] = viewWeekStartIso.split('-').map(Number)
  const weekStart = new Date(wkY || today.getFullYear(), (wkM || 1) - 1, wkD || 1)
  const weekDays = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(weekStart)
    d.setDate(weekStart.getDate() + idx)
    return {
      year: d.getFullYear(),
      month: d.getMonth(),
      day: d.getDate(),
      iso: toIsoDate(d.getFullYear(), d.getMonth(), d.getDate()),
      label: weekdays[d.getDay()],
    }
  })

  const weekEndDate = new Date(weekStart)
  weekEndDate.setDate(weekStart.getDate() + 6)
  const weekRangeTitle = (() => {
    const startFmt = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      ...(weekStart.getFullYear() !== weekEndDate.getFullYear() ? { year: 'numeric' } : {}),
    }).format(weekStart)
    const endFmt = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(weekEndDate)
    return `${startFmt} – ${endFmt}`
  })()

  function shiftMonth(delta: number) {
    const d = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
  }

  function shiftWeek(deltaWeeks: number) {
    const nextStart = new Date(weekStart)
    nextStart.setDate(weekStart.getDate() + deltaWeeks * 7)
    const nextStartIso = toIsoDate(
      nextStart.getFullYear(),
      nextStart.getMonth(),
      nextStart.getDate()
    )
    setViewWeekStartIso(nextStartIso)
    setViewYear(nextStart.getFullYear())
    setViewMonth(nextStart.getMonth())
  }

  function handleNavigatePeriod(delta: number) {
    if (calendarView === 'week') {
      shiftWeek(delta)
    } else {
      shiftMonth(delta)
    }
  }

  function switchToWeekView() {
    setCalendarView('week')
    setViewYear(today.getFullYear())
    setViewMonth(today.getMonth())
    setViewWeekStartIso(todayWeekStartIso)
    setSelectedIso(null)
    setEntryDate(todayIso)
  }

  function jumpToToday() {
    setViewYear(today.getFullYear())
    setViewMonth(today.getMonth())
    setViewWeekStartIso(todayWeekStartIso)
    setSelectedIso(null)
    setEntryDate(todayIso)
  }

  function handleSelectDay(iso: string) {
    setSelectedIso(iso)
    setEntryDate(iso)
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const targetIso = entryDate || focusedIso || todayIso
    const resolvedTime = entryTime ? formatTime12h(entryTime) : timeOrAmount.trim() || 'All day'
    addResponsibility({
      title: title.trim(),
      type,
      isoDate: targetIso,
      dateLabel: formatShortDueDate(targetIso),
      timeOrAmount: resolvedTime,
      isMajor,
      status: 'upcoming',
      linkedSystem: type === 'bill' ? 'Finances' : 'Calendar',
    })
    setTitle('')
    setEntryTime('')
    setTimeOrAmount('')
    setIsMajor(false)
  }

  function getDayItems(year: number, monthIdx: number, dayNum: number) {
    const bills = state.bills.filter((bill) =>
      doesBillOccurOnCalendarDay(bill, year, monthIdx, dayNum)
    )
    const events = state.responsibilities.filter((r) =>
      doesResponsibilityOccurOnCalendarDay(r, year, monthIdx, dayNum)
    )
    return { bills, events }
  }

  function getDayFitness(iso: string): DateFitnessSnapshot {
    return getDateFitnessSnapshot(
      iso,
      todayIso,
      state.workouts,
      state.workoutLogs,
      state.weightLogs,
      state.fitnessProfile.planStartIso
    )
  }

  function getFitnessBadgesForDay(snap: DateFitnessSnapshot, iso: string) {
    const out: Array<{ key: string; className: string; text: string }> = []
    if (snap.status === 'done') {
      const doneLabel = snap.scheduledWorkout?.focus || snap.logsOnDate[0]?.workoutLabel || 'Workout'
      out.push({
        key: `wo-done-${iso}`,
        className: 'calendar-day-tag workout-done',
        text: `✓ ${doneLabel}`,
      })
    } else if (snap.status === 'missed') {
      out.push({
        key: `wo-miss-${iso}`,
        className: 'calendar-day-tag workout-missed',
        text: `Missed · ${snap.scheduledWorkout?.focus || 'Workout'}`,
      })
    } else if (snap.status === 'scheduled' && iso >= todayIso && snap.scheduledWorkout) {
      out.push({
        key: `wo-plan-${iso}`,
        className: 'calendar-day-tag workout-planned',
        text: snap.scheduledWorkout.focus,
      })
    }

    if (snap.weightOnDate) {
      out.push({
        key: `wl-${iso}`,
        className: 'calendar-day-tag weighin',
        text: `${snap.weightOnDate.weightLbs} lbs`,
      })
    }
    return out
  }

  function getDayBig3(iso: string) {
    return state.priorities.filter(
      (p) =>
        p.scope === 'daily' &&
        p.isMajor &&
        (p.dateIso === iso || (!p.dateIso && iso === todayIso))
    )
  }

  function handleAddBig3ForSelectedDay(e: React.FormEvent) {
    e.preventDefault()
    if (!big3Draft.trim()) return
    addPriority(big3Draft, big3Domain, 'daily', true, focusedIso)
    setBig3Draft('')
  }

  function renderBig3DotsOnly(iso: string) {
    const big3 = getDayBig3(iso)
    if (big3.length === 0) return null

    return (
      <span className="cal-big3-trigger" title="Big 3 priorities set for this day">
        <Star size={9} />
        <span className="cal-big3-dots">
          {big3.map((item) => (
            <span key={item.id} className={item.completed ? 'done' : ''} />
          ))}
        </span>
      </span>
    )
  }

  function renderDayHoverSummary(
    iso: string,
    bills: BillItem[],
    events: ResponsibilityItem[],
    fitnessSnap: DateFitnessSnapshot,
    alignRight: boolean,
    openBelow: boolean
  ) {
    const big3 = getDayBig3(iso)
    const hasFitnessInfo =
      fitnessSnap.weightOnDate !== null ||
      fitnessSnap.logsOnDate.length > 0 ||
      fitnessSnap.status === 'missed' ||
      (fitnessSnap.status === 'scheduled' && iso >= todayIso)

    if (big3.length === 0 && bills.length === 0 && events.length === 0 && !hasFitnessInfo) {
      return null
    }

    return (
      <div
        className={`cal-big3-popover ${alignRight ? 'align-right' : ''} ${
          openBelow ? 'open-below' : ''
        }`}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '7px',
            paddingBottom: '6px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '10px',
              letterSpacing: '0.06em',
              color: 'var(--accent-bright)',
            }}
          >
            {formatShortDueDate(iso).toUpperCase()} · OVERVIEW
          </span>
          {big3.length > 0 && (
            <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
              Big 3: {big3.filter((b) => b.completed).length}/{big3.length}
            </span>
          )}
        </div>

        {big3.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {big3.map((item, idx) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '6px',
                  fontSize: '11.5px',
                  lineHeight: 1.35,
                  color: item.completed ? 'var(--text-muted)' : 'var(--text-primary)',
                  textDecoration: item.completed ? 'line-through' : 'none',
                }}
              >
                <span
                  style={{
                    color: item.completed ? 'var(--emerald)' : 'var(--accent-bright)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10px',
                    marginTop: '1px',
                  }}
                >
                  {item.completed ? '✓' : `P${idx + 1}`}
                </span>
                <span>{item.title}</span>
              </div>
            ))}
          </div>
        )}

        {(events.length > 0 || bills.length > 0) && (
          <div
            style={{
              marginTop: big3.length > 0 ? '8px' : '0',
              paddingTop: big3.length > 0 ? '7px' : '0',
              borderTop: big3.length > 0 ? '1px solid var(--border-subtle)' : 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '9.5px',
                color: 'var(--text-muted)',
                letterSpacing: '0.06em',
                marginBottom: '2px',
              }}
            >
              SCHEDULED & BILLS
            </div>
            {events.map((ev) => (
              <div
                key={ev.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '8px',
                  fontSize: '11.5px',
                  color:
                    ev.type === 'appointment'
                      ? '#bae6fd'
                      : ev.type === 'deadline'
                      ? '#fecdd3'
                      : '#bae6fd',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {ev.title}
                </span>
                <span style={{ fontSize: '10.5px', opacity: 0.85, flexShrink: 0 }}>
                  {ev.timeOrAmount}
                </span>
              </div>
            ))}
            {bills.map((bill) => (
              <div
                key={bill.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '8px',
                  fontSize: '11.5px',
                  color: '#bbf7d0',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {bill.name}
                </span>
                <span className="tabular" style={{ fontSize: '10.5px', flexShrink: 0 }}>
                  {formatUsdExact(getBillAmountForMonth(bill, iso.slice(0, 7)))}
                </span>
              </div>
            ))}
          </div>
        )}

        {hasFitnessInfo && (
          <div
            style={{
              marginTop: big3.length > 0 || events.length > 0 || bills.length > 0 ? '8px' : '0',
              paddingTop: big3.length > 0 || events.length > 0 || bills.length > 0 ? '7px' : '0',
              borderTop:
                big3.length > 0 || events.length > 0 || bills.length > 0
                  ? '1px solid var(--border-subtle)'
                  : 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '9.5px',
                color: 'var(--text-muted)',
                letterSpacing: '0.06em',
                marginBottom: '2px',
              }}
            >
              FITNESS &amp; WEIGH-IN
            </div>
            {fitnessSnap.status === 'done' && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '8px',
                  fontSize: '11.5px',
                  color: '#7dd3fc',
                }}
              >
                <span>✓ {fitnessSnap.logsOnDate[0]?.workoutLabel || fitnessSnap.scheduledWorkout?.day}</span>
                <span style={{ fontSize: '10.5px', flexShrink: 0 }}>Done</span>
              </div>
            )}
            {fitnessSnap.status === 'missed' && fitnessSnap.scheduledWorkout && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '8px',
                  fontSize: '11.5px',
                  color: '#fde68a',
                }}
              >
                <span>{fitnessSnap.scheduledWorkout.day}</span>
                <span style={{ fontSize: '10.5px', flexShrink: 0 }}>Missed</span>
              </div>
            )}
            {fitnessSnap.status === 'scheduled' && iso >= todayIso && fitnessSnap.scheduledWorkout && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '8px',
                  fontSize: '11.5px',
                  color: '#bae6fd',
                }}
              >
                <span>{fitnessSnap.scheduledWorkout.day}</span>
                <span style={{ fontSize: '10.5px', flexShrink: 0 }}>Planned</span>
              </div>
            )}
            {fitnessSnap.weightOnDate && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '8px',
                  fontSize: '11.5px',
                  color: '#ddd6fe',
                }}
              >
                <span>Weekly Weigh-In</span>
                <span className="tabular" style={{ fontSize: '10.5px', fontWeight: 600 }}>
                  {fitnessSnap.weightOnDate.weightLbs} lbs
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  const selectedDayBig3 = getDayBig3(focusedIso)
  const selectedDayFitness = getDayFitness(focusedIso)
  const selectedDayData = getDayItems(
    selectedDateObj.getFullYear(),
    selectedDateObj.getMonth(),
    selectedDateObj.getDate()
  )
  const selectedDayTitle = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  }).format(selectedDateObj)

  return (
    <section>
      <div className="page-header">
        <div>
          <div className="page-header-eyebrow">CALENDAR · EXECUTIVE SCHEDULE</div>
          <h1>Calendar</h1>
        </div>
      </div>

      <div className="calendar-cockpit-grid">
        {/* Left Column: Compact Calendar + Big 3 / Selected Day */}
        <div className="calendar-cockpit-left">
          <article className="os-panel" style={{ overflow: 'visible', padding: '18px 20px' }}>
            <div className="os-panel-header" style={{ flexWrap: 'wrap', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="os-icon-tile">
                  <CalendarIcon size={15} />
                </span>
                <div>
                  <h2 className="os-panel-title" style={{ fontSize: '18px' }}>
                    {calendarView === 'week' ? weekRangeTitle : monthTitle}
                  </h2>
                  <div className="cal-legend-row" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
                    <span className="calendar-day-tag" style={{ fontSize: '9.5px', padding: '1px 6px' }}>Event</span>
                    <span className="calendar-day-tag appointment" style={{ fontSize: '9.5px', padding: '1px 6px' }}>Appointment</span>
                    <span className="calendar-day-tag deadline" style={{ fontSize: '9.5px', padding: '1px 6px' }}>Deadline</span>
                    <span className="calendar-day-tag bill" style={{ fontSize: '9.5px', padding: '1px 6px' }}>Bill</span>
                    <span className="calendar-day-tag workout-done" style={{ fontSize: '9.5px', padding: '1px 6px' }}>Workout</span>
                    <span className="calendar-day-tag workout-missed" style={{ fontSize: '9.5px', padding: '1px 6px' }}>Missed</span>
                    <span className="calendar-day-tag weighin" style={{ fontSize: '9.5px', padding: '1px 6px' }}>Weigh-In</span>
                  </div>
                </div>
              </div>

              <div className="cal-toolbar-controls" data-cal-keep="true">
                <div className="pill-tabs">
                  <button
                    type="button"
                    className={`pill-tab ${calendarView === 'month' ? 'active' : ''}`}
                    onClick={() => setCalendarView('month')}
                  >
                    Month
                  </button>
                  <button
                    type="button"
                    className={`pill-tab ${calendarView === 'week' ? 'active' : ''}`}
                    onClick={switchToWeekView}
                  >
                    Week
                  </button>
                </div>

                <button
                  type="button"
                  className="os-btn cal-today-btn"
                  onClick={jumpToToday}
                  title="Jump to current day"
                >
                  Today
                </button>

                <div className="cal-nav-stepper">
                  <button
                    type="button"
                    className="cal-stepper-btn"
                    onClick={() => handleNavigatePeriod(-1)}
                    title={calendarView === 'week' ? 'Previous week' : 'Previous month'}
                    aria-label={calendarView === 'week' ? 'Previous week' : 'Previous month'}
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    type="button"
                    className="cal-stepper-btn"
                    onClick={() => handleNavigatePeriod(1)}
                    title={calendarView === 'week' ? 'Next week' : 'Next month'}
                    aria-label={calendarView === 'week' ? 'Next week' : 'Next month'}
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            </div>

            {calendarView === 'month' ? (
              <div className="calendar-month-grid">
                {weekdays.map((d) => (
                  <div key={d} className="calendar-weekday">
                    {d}
                  </div>
                ))}
                {leadingEmptyDays.map((emptyIdx) => (
                  <div
                    key={`empty-${emptyIdx}`}
                    className="calendar-day-cell"
                    style={{ opacity: 0.2, pointerEvents: 'none' }}
                  />
                ))}
                {days.map((day) => {
                  const iso = toIsoDate(viewYear, viewMonth, day)
                  const isToday = iso === todayIso
                  const isSelected = iso === selectedIso
                  const cellSlot = firstDayOfWeek + (day - 1)
                  const colIdx = cellSlot % 7
                  const rowIdx = Math.floor(cellSlot / 7)
                  const { bills, events } = getDayItems(viewYear, viewMonth, day)
                  const fitnessSnap = getDayFitness(iso)
                  const fitnessBadges = getFitnessBadgesForDay(fitnessSnap, iso)

                  const cellBadges = [
                    ...events.map((ev) => ({
                      key: `ev-${ev.id}`,
                      className: `calendar-day-tag ${ev.type} ${ev.isMajor ? 'major' : ''}`,
                      text:
                        ev.timeOrAmount && ev.timeOrAmount !== 'All day' && ev.timeOrAmount !== '—'
                          ? `${ev.timeOrAmount} · ${ev.title}`
                          : ev.title,
                    })),
                    ...bills.map((bill) => ({
                      key: `bill-${bill.id}`,
                      className: 'calendar-day-tag bill',
                      text: `${bill.name} · ${formatUsd(getBillAmountForMonth(bill, iso.slice(0, 7)))}`,
                    })),
                    ...fitnessBadges,
                  ]
                  const visibleBadges = cellBadges.slice(0, 2)
                  const extraCount = cellBadges.length - visibleBadges.length

                  return (
                    <button
                      key={day}
                      type="button"
                      data-cal-keep="true"
                      onClick={() => handleSelectDay(iso)}
                      className={`calendar-day-cell ${isToday ? 'today' : ''} ${
                        isSelected ? 'selected' : ''
                      }`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
                        <span
                          className="tabular"
                          style={{
                            color: isToday ? 'var(--accent-bright)' : 'var(--text-secondary)',
                            fontWeight: isToday ? 600 : 500,
                          }}
                        >
                          {day}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {renderBig3DotsOnly(iso)}
                          {isToday && (
                            <span
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '8.5px',
                                color: 'var(--accent-bright)',
                              }}
                            >
                              NOW
                            </span>
                          )}
                        </div>
                      </div>

                      {renderDayHoverSummary(iso, bills, events, fitnessSnap, colIdx >= 4, rowIdx === 0)}

                      {visibleBadges.length > 0 && (
                        <div className="calendar-day-tags">
                          {visibleBadges.map((b) => (
                            <span key={b.key} className={b.className} style={{ fontSize: '10px', padding: '2px 5px' }}>
                              {b.text}
                            </span>
                          ))}
                          {extraCount > 0 && (
                            <span className="cal-extra-count" style={{ fontSize: '9.5px', color: 'var(--text-muted)', paddingLeft: '2px' }}>
                              +{extraCount} more
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="calendar-week-grid">
                {weekDays.map((wd, wdIdx) => {
                  const isToday = wd.iso === todayIso
                  const isSelected = wd.iso === selectedIso
                  const { bills, events } = getDayItems(wd.year, wd.month, wd.day)
                  const fitnessSnap = getDayFitness(wd.iso)
                  const fitnessBadges = getFitnessBadgesForDay(fitnessSnap, wd.iso)
                  return (
                    <div
                      key={wd.iso}
                      data-cal-keep="true"
                      onClick={() => handleSelectDay(wd.iso)}
                      className={`calendar-week-col ${isToday ? 'today' : ''} ${
                        isSelected ? 'selected' : ''
                      }`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{wd.label}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                          {renderBig3DotsOnly(wd.iso)}
                          <span
                            className="tabular"
                            style={{
                              fontSize: '15px',
                              fontWeight: isToday ? 600 : 500,
                              color: isToday ? 'var(--accent-bright)' : 'var(--text-primary)',
                            }}
                          >
                            {wd.day}
                          </span>
                        </div>
                      </div>
                      {renderDayHoverSummary(wd.iso, bills, events, fitnessSnap, wdIdx >= 4, true)}

                      <div className="calendar-day-tags" style={{ gap: '5px' }}>
                        {events.map((ev) => (
                          <div
                            key={ev.id}
                            className={`calendar-day-tag ${ev.type} ${ev.isMajor ? 'major' : ''}`}
                            style={{ whiteSpace: 'normal', padding: '5px 7px' }}
                          >
                            <div>
                              <div style={{ fontSize: '9.5px', opacity: 0.85 }}>{ev.timeOrAmount}</div>
                              <div>{ev.title}</div>
                            </div>
                          </div>
                        ))}
                        {bills.map((bill) => (
                          <div
                            key={bill.id}
                            className="calendar-day-tag bill"
                            style={{ whiteSpace: 'normal', padding: '5px 7px' }}
                          >
                            <div>
                              <div style={{ fontSize: '9.5px', opacity: 0.85 }}>
                                {formatUsdExact(getBillAmountForMonth(bill, wd.iso.slice(0, 7)))}
                              </div>
                              <div>{bill.name}</div>
                            </div>
                          </div>
                        ))}
                        {fitnessBadges.map((fb) => (
                          <div
                            key={fb.key}
                            className={fb.className}
                            style={{ whiteSpace: 'normal', padding: '5px 7px' }}
                          >
                            <span>{fb.text}</span>
                          </div>
                        ))}
                        {events.length === 0 && bills.length === 0 && fitnessBadges.length === 0 && (
                          <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>Open</span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </article>

          {/* Below Calendar: Big 3 + Selected Day Details side by side */}
          <div className="ceo-focus-bar" data-cal-keep="true">
            <article className="os-panel" style={{ padding: '16px 18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <Star size={14} style={{ color: 'var(--accent-bright)' }} />
                  <strong style={{ fontSize: '13.5px', fontWeight: 500 }}>
                    {focusedIso === todayIso
                      ? 'Daily Big 3 Priorities'
                      : `Big 3 · ${formatShortDueDate(focusedIso)}`}
                  </strong>
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-muted)' }}>
                  {focusedIso === todayIso
                    ? 'TODAY'
                    : focusedIso > todayIso
                    ? 'PLANNED'
                    : 'ARCHIVED'}
                </span>
              </div>

              {selectedDayBig3.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                  No Big 3 set for {formatShortDueDate(focusedIso)}.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '8px' }}>
                  {selectedDayBig3.map((p, idx) => (
                    <div
                      key={p.id}
                      className={`priority-row ${p.completed ? 'completed' : ''}`}
                      style={{ padding: '7px 10px' }}
                    >
                      <button
                        type="button"
                        className={`priority-check ${p.completed ? 'checked' : ''}`}
                        onClick={() => togglePriority(p.id)}
                        style={{ width: '17px', height: '17px', borderRadius: '5px' }}
                      >
                        {p.completed && <Check size={11} strokeWidth={2.5} />}
                      </button>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--accent-bright)' }}>
                        P{idx + 1}
                      </span>
                      <span className="priority-title" style={{ fontSize: '12.5px', flex: 1 }}>
                        {p.title}
                      </span>
                      <ActionMenu
                        ariaLabel="Priority actions"
                        items={[
                          {
                            label: p.completed ? 'Mark incomplete' : 'Mark complete',
                            icon: <Check size={13} />,
                            onClick: () => togglePriority(p.id),
                          },
                          {
                            label: 'Delete priority',
                            icon: <Trash2 size={13} />,
                            danger: true,
                            onClick: () => deletePriority(p.id),
                          },
                        ]}
                      />
                    </div>
                  ))}
                </div>
              )}

              {selectedDayBig3.length < 3 && (
                <form
                  className="priority-add-form"
                  onSubmit={handleAddBig3ForSelectedDay}
                  style={{ gap: '6px', marginTop: 'auto' }}
                >
                  <input
                    value={big3Draft}
                    onChange={(e) => setBig3Draft(e.target.value)}
                    placeholder={`Set P${selectedDayBig3.length + 1} for ${formatShortDueDate(
                      focusedIso
                    )}...`}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      height: '32px',
                      padding: '0 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-input)',
                      fontSize: '12px',
                      outline: 'none',
                    }}
                  />
                  <select
                    value={big3Domain}
                    onChange={(e) => setBig3Domain(e.target.value as PriorityItem['domain'])}
                    aria-label="Priority domain"
                    style={{
                      height: '32px',
                      padding: '0 6px',
                      borderRadius: '8px',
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
                  <button
                    type="submit"
                    className="os-btn os-btn-primary"
                    style={{ height: '32px', padding: '0 10px' }}
                  >
                    <Plus size={13} />
                    Set
                  </button>
                </form>
              )}
            </article>

            <article className="os-panel" style={{ padding: '16px 18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <div>
                  <strong style={{ fontSize: '13.5px', fontWeight: 500 }}>{selectedDayTitle}</strong>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Selected day schedule & bills
                  </div>
                </div>
                <span className="badge-delta accent tabular">
                  {selectedDayData.bills.length + selectedDayData.events.length} items
                </span>
              </div>

              {selectedDayData.bills.length === 0 && selectedDayData.events.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Clear day — open for deep work or schedule an entry on the right.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '145px', overflowY: 'auto' }}>
                  {selectedDayData.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="os-subcard"
                      style={{ padding: '7px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: ev.isMajor ? 600 : 450 }}>
                        <span style={{ color: 'var(--accent-bright)', marginRight: '6px' }}>{ev.timeOrAmount}</span>
                        {ev.title}
                      </span>
                      <ActionMenu
                        ariaLabel="Event actions"
                        items={[
                          {
                            label: 'Delete entry',
                            icon: <Trash2 size={13} />,
                            danger: true,
                            onClick: () => deleteResponsibility(ev.id),
                          },
                        ]}
                      />
                    </div>
                  ))}
                  {selectedDayData.bills.map((bill) => {
                    const selMonth = (selectedIso ?? todayIso).slice(0, 7)
                    const billAmt = getBillAmountForMonth(bill, selMonth)
                    const paid = isBillPaidForMonth(bill, selMonth)
                    return (
                    <div
                      key={bill.id}
                      className="os-subcard"
                      style={{ padding: '7px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <span style={{ fontSize: '12px', color: '#bbf7d0' }}>
                        Bill · {bill.name} ({formatUsdExact(billAmt)})
                      </span>
                      <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                        {paid ? 'Paid · ' : ''}
                        {bill.frequency}
                        {bill.autopay ? ' · Autopay' : ''}
                      </span>
                    </div>
                    )
                  })}
                </div>
              )}
            </article>
          </div>

          {/* Small Color-Coded Fitness & Weigh-In Strip for Selected Day */}
          <article
            className="os-panel"
            data-cal-keep="true"
            style={{
              padding: '14px 18px',
              borderColor:
                selectedDayFitness.status === 'done'
                  ? 'rgba(56, 189, 248, 0.34)'
                  : selectedDayFitness.status === 'missed'
                    ? 'rgba(251, 191, 36, 0.34)'
                    : 'rgba(167, 139, 250, 0.24)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span
                  className="os-icon-tile"
                  style={{
                    width: '30px',
                    height: '30px',
                    color: '#7dd3fc',
                    borderColor: 'rgba(56, 189, 248, 0.3)',
                    background: 'rgba(56, 189, 248, 0.1)',
                  }}
                >
                  <Dumbbell size={14} />
                </span>
                <div>
                  <strong style={{ fontSize: '13px', fontWeight: 550 }}>
                    Fitness &amp; Weigh-In · {formatShortDueDate(focusedIso)}
                  </strong>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    {selectedDayFitness.status === 'done'
                      ? `Completed: ${selectedDayFitness.logsOnDate[0]?.workoutLabel || selectedDayFitness.scheduledWorkout?.day}`
                      : selectedDayFitness.status === 'missed'
                        ? `Missed workout: ${selectedDayFitness.scheduledWorkout?.day}`
                        : selectedDayFitness.scheduledWorkout && !selectedDayFitness.scheduledWorkout.isRestDay
                          ? `Planned: ${selectedDayFitness.scheduledWorkout.day}`
                          : selectedDayFitness.weekday === 'Sun'
                            ? 'Sunday · Optional Cardio & Weigh-In'
                            : 'Scheduled Rest / Recovery'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {selectedDayFitness.status === 'done' && (
                  <span className="calendar-day-tag workout-done">✓ Succeeded</span>
                )}
                {selectedDayFitness.status === 'missed' && (
                  <span className="calendar-day-tag workout-missed">Missed</span>
                )}
                {selectedDayFitness.weightOnDate && (
                  <span className="calendar-day-tag weighin tabular">
                    Weigh-In: {selectedDayFitness.weightOnDate.weightLbs} lbs
                  </span>
                )}
                <button
                  type="button"
                  className="mini-ctrl-btn"
                  onClick={() => setActiveSection('fitness')}
                >
                  Open Fitness
                  <ArrowUpRight size={11} />
                </button>
              </div>
            </div>
          </article>
        </div>

        {/* Right Column: Schedule New Entry + Upcoming Responsibilities */}
        <div className="calendar-cockpit-right">
          <article className="os-panel" data-cal-keep="true" style={{ padding: '18px 20px' }}>
            <div className="os-panel-header" style={{ marginBottom: '12px' }}>
              <div>
                <h2 className="os-panel-title">Schedule New Entry</h2>
                <p className="os-panel-subtitle">
                  Appointments, deep-work blocks & deadlines
                </p>
              </div>
            </div>

            <div className="pill-tabs" style={{ marginBottom: '12px' }}>
              {[
                { label: 'Deep Work', t: 'event' as const, major: true },
                { label: 'Doctor / Appt', t: 'appointment' as const, major: false },
                { label: 'Deadline', t: 'deadline' as const, major: true },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="pill-tab"
                  onClick={() => {
                    setType(preset.t)
                    setIsMajor(preset.major)
                    if (!title) setTitle(preset.label)
                  }}
                >
                  + {preset.label}
                </button>
              ))}
            </div>

            <form className="form-stack" onSubmit={handleAdd}>
              <div className="field-group">
                <label htmlFor="cal-title">Title</label>
                <input
                  id="cal-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Doctor Visit, Board Review, Deep Work"
                  required
                />
              </div>

              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="cal-type">Category</label>
                  <select
                    id="cal-type"
                    value={type}
                    onChange={(e) => setType(e.target.value as ResponsibilityItem['type'])}
                  >
                    <option value="event">Event / Deep Work</option>
                    <option value="appointment">Appointment</option>
                    <option value="deadline">Major Deadline</option>
                    <option value="bill">Bill Due Date</option>
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor="cal-date">Date</label>
                  <input
                    ref={entryDateRef}
                    id="cal-date"
                    type="date"
                    value={entryDate}
                    onChange={(e) => {
                      setEntryDate(e.target.value)
                      if (e.target.value) setSelectedIso(e.target.value)
                    }}
                    onClick={() => {
                      try {
                        entryDateRef.current?.showPicker?.()
                      } catch {
                        // Ignore
                      }
                    }}
                  />
                </div>
              </div>

              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="cal-time-picker">Specific Time</label>
                  <input
                    ref={entryTimeRef}
                    id="cal-time-picker"
                    type="time"
                    value={entryTime}
                    onChange={(e) => setEntryTime(e.target.value)}
                    onClick={() => {
                      try {
                        entryTimeRef.current?.showPicker?.()
                      } catch {
                        // Ignore
                      }
                    }}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="cal-time">Or Note / Amount</label>
                  <input
                    id="cal-time"
                    value={timeOrAmount}
                    onChange={(e) => setTimeOrAmount(e.target.value)}
                    placeholder="e.g., Dr. Smith or $120"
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
                Highlight as Major Task on Calendar
              </label>

              <button type="submit" className="os-btn os-btn-primary" style={{ alignSelf: 'flex-start' }}>
                <Plus size={14} />
                Add to Calendar
              </button>
            </form>
          </article>

          <UpcomingResponsibilitiesWidget />
        </div>
      </div>
    </section>
  )
}

export function NotesPage() {
  const {
    state,
    addNote,
    updateNote,
    deleteNote,
    addPriority,
    addProject,
    setActiveSection,
  } = useJarvis()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [category, setCategory] = useState<NoteEntry['category']>('Quick Note')
  const [filter, setFilter] = useState<string>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [openNoteId, setOpenNoteId] = useState<string | null>(null)
  const [tagDraft, setTagDraft] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [promotedToast, setPromotedToast] = useState<string | null>(null)

  const openedNote = state.notes.find((n) => n.id === openNoteId) ?? null

  function createNoteAndMaybeOpen(openAfter: boolean) {
    if (!title.trim() && !body.trim()) return
    const id = addNote({
      title: title.trim() || 'Untitled Note',
      body: body.trim(),
      tags: [],
      pinned: false,
      category,
    })
    setTitle('')
    setBody('')
    if (openAfter) {
      setOpenNoteId(id)
    }
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    createNoteAndMaybeOpen(false)
  }

  function handleAddTag(e: React.FormEvent) {
    e.preventDefault()
    if (!openedNote) return
    const cleaned = tagDraft.trim().replace(/^#/, '').toLowerCase()
    if (!cleaned) return
    const existing = openedNote.tags ?? []
    if (!existing.includes(cleaned)) {
      updateNote(openedNote.id, { tags: [...existing, cleaned] })
    }
    setTagDraft('')
  }

  function handleRemoveTag(tagToRemove: string) {
    if (!openedNote) return
    updateNote(openedNote.id, {
      tags: (openedNote.tags ?? []).filter((t) => t !== tagToRemove),
    })
  }

  function handleCopyNote() {
    if (!openedNote) return
    const content = `# ${openedNote.title}\n\n${openedNote.body}`
    navigator.clipboard?.writeText(content).catch(() => {})
    setCopiedId(openedNote.id)
    setTimeout(() => setCopiedId(null), 1800)
  }

  function handleExportNote() {
    if (!openedNote) return
    const tagsLine =
      openedNote.tags && openedNote.tags.length > 0
        ? `Tags: ${openedNote.tags.map((t) => `#${t}`).join(' ')}\n`
        : ''
    const md = `# ${openedNote.title}\nCategory: ${openedNote.category}\n${tagsLine}\n${openedNote.body}\n`
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    const safeName = openedNote.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'note'
    a.download = `${safeName}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  function handleSendToTasks() {
    if (!openedNote) return
    addPriority(openedNote.title, 'Personal', 'daily', false)
    setPromotedToast('Added to Tasks')
    setTimeout(() => setPromotedToast(null), 2200)
  }

  function handleLaunchAsProject() {
    if (!openedNote) return
    addProject({
      name: openedNote.title,
      domain: openedNote.category,
      description: openedNote.body.slice(0, 180),
      status: 'Planning',
      progress: 0,
      nextMilestone: 'Review initial note & plan steps',
    })
    setOpenNoteId(null)
    setActiveSection('projects')
  }

  function countNoteWords(text: string): number {
    const trimmed = text.trim()
    return trimmed ? trimmed.split(/\s+/).length : 0
  }

  const visibleNotes = [...state.notes]
    .filter((n) => {
      if (filter !== 'All' && n.category !== filter) return false
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const inTitle = n.title.toLowerCase().includes(q)
        const inBody = n.body.toLowerCase().includes(q)
        const inTags = (n.tags ?? []).some((t) => t.toLowerCase().includes(q))
        return inTitle || inBody || inTags
      }
      return true
    })
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))

  const openedWords = openedNote ? countNoteWords(openedNote.body) : 0
  const readMins = Math.max(1, Math.ceil(openedWords / 200))

  return (
    <section>
      <div className="page-header">
        <div>
          <div className="page-header-eyebrow">NOTES & IDEAS</div>
          <h1>Notes & Ideas</h1>
        </div>
      </div>

      <div className="notes-cockpit-grid">
        <article className="os-panel notes-panel-fill">
          <div className="os-panel-header">
            <div>
              <h2 className="os-panel-title">New Note</h2>
              <p className="os-panel-subtitle">Quick capture · click saved notes to expand &amp; format</p>
            </div>
            <span className="os-icon-tile">
              <NotebookPen size={15} />
            </span>
          </div>

          <form
            className="form-stack"
            onSubmit={handleSave}
            style={{ flex: 1, minHeight: 0 }}
          >
            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="note-title">Title</label>
                <input
                  id="note-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Note or idea title"
                  required
                />
              </div>
              <div className="field-group">
                <label htmlFor="note-cat">Category</label>
                <select
                  id="note-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as NoteEntry['category'])}
                >
                  <option value="Quick Note">Quick Note</option>
                  <option value="Idea">Idea</option>
                  <option value="Research">Research</option>
                  <option value="Saved Link">Saved Link</option>
                </select>
              </div>
            </div>

            <div className="field-group" style={{ flex: 1, minHeight: 0 }}>
              <label htmlFor="note-body">Content</label>
              <textarea
                id="note-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Jot down a quick thought, or save & open for full rich-text formatting..."
                style={{ flex: 1, minHeight: '160px', resize: 'none' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button type="submit" className="os-btn os-btn-primary">
                <Plus size={14} />
                Save Note
              </button>
              <button
                type="button"
                className="os-btn"
                onClick={() => createNoteAndMaybeOpen(true)}
              >
                Save &amp; Open Editor
              </button>
            </div>
          </form>
        </article>

        <article className="os-panel notes-panel-fill">
          <div className="os-panel-header" style={{ marginBottom: '10px', flexWrap: 'wrap' }}>
            <div>
              <h2 className="os-panel-title">Saved Notes</h2>
              <p className="os-panel-subtitle">
                {state.notes.length} saved · click any note to open
              </p>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '7px',
                height: '32px',
                padding: '0 10px',
                borderRadius: '999px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-input)',
                width: '210px',
              }}
            >
              <Search size={13} style={{ color: 'var(--text-muted)' }} />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notes or #tags..."
                aria-label="Search saved notes"
                style={{
                  border: 0,
                  outline: 0,
                  background: 'transparent',
                  fontSize: '12px',
                  width: '100%',
                }}
              />
            </div>
          </div>

          <div className="pill-tabs" style={{ marginBottom: '12px' }}>
            {['All', 'Quick Note', 'Idea', 'Research', 'Saved Link'].map((cat) => (
              <button
                key={cat}
                type="button"
                className={`pill-tab ${filter === cat ? 'active' : ''}`}
                onClick={() => setFilter(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {visibleNotes.length === 0 ? (
            <div
              className="os-subcard"
              style={{ borderStyle: 'dashed', color: 'var(--text-muted)', fontSize: '12.5px' }}
            >
              {state.notes.length === 0
                ? 'No notes saved yet. Capture your first thought on the left.'
                : 'No notes match your filter.'}
            </div>
          ) : (
            <div className="notes-scroll-list">
              {visibleNotes.map((note) => (
                <div
                  key={note.id}
                  className="os-subcard"
                  onClick={() => setOpenNoteId(note.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setOpenNoteId(note.id)
                    }
                  }}
                  style={{
                    cursor: 'pointer',
                    overflowWrap: 'anywhere',
                    borderColor: note.pinned ? 'rgba(138, 134, 255, 0.34)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                      {note.pinned && (
                        <Pin size={12} style={{ color: 'var(--accent-bright)', flexShrink: 0 }} />
                      )}
                      <strong style={{ fontSize: '13.5px', fontWeight: 500, overflowWrap: 'anywhere' }}>
                        {note.title}
                      </strong>
                    </div>
                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="badge-delta accent">{note.category}</span>
                      <ActionMenu
                        ariaLabel="Note actions"
                        items={[
                          {
                            label: 'Open note',
                            icon: <FileText size={13} />,
                            onClick: () => setOpenNoteId(note.id),
                          },
                          {
                            label: note.pinned ? 'Unpin note' : 'Pin to top',
                            icon: <Pin size={13} />,
                            onClick: () => updateNote(note.id, { pinned: !note.pinned }),
                          },
                          {
                            label: 'Delete note',
                            icon: <Trash2 size={13} />,
                            danger: true,
                            onClick: () => deleteNote(note.id),
                          },
                        ]}
                      />
                    </div>
                  </div>
                  {note.body && (
                    <p
                      className="board-card-preview"
                      style={{
                        margin: 0,
                        fontSize: '12.5px',
                        color: 'var(--text-secondary)',
                        lineHeight: 1.5,
                        WebkitLineClamp: 3,
                      }}
                    >
                      {note.body}
                    </p>
                  )}
                  <div
                    style={{
                      marginTop: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                      {(note.tags ?? []).map((t) => (
                        <span key={t} className="note-tag-pill">
                          #{t}
                        </span>
                      ))}
                    </div>
                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      {note.updatedAt}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      </div>

      {openedNote && (
        <div className="modal-backdrop" onClick={() => setOpenNoteId(null)}>
          <div className="notion-modal-card large" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
              <div className="pill-tabs">
                {(['Quick Note', 'Idea', 'Research', 'Saved Link'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`pill-tab ${openedNote.category === cat ? 'active' : ''}`}
                    onClick={() => updateNote(openedNote.id, { category: cat })}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`mini-ctrl-btn ${openedNote.pinned ? 'active' : ''}`}
                  onClick={() => updateNote(openedNote.id, { pinned: !openedNote.pinned })}
                  title="Pin note to top"
                >
                  <Pin size={12} />
                  {openedNote.pinned ? 'Pinned' : 'Pin'}
                </button>
                <button
                  type="button"
                  className="mini-ctrl-btn"
                  onClick={handleSendToTasks}
                  title="Create a task from this note"
                >
                  <CheckSquare size={12} />
                  {promotedToast ?? 'To Task'}
                </button>
                <button
                  type="button"
                  className="mini-ctrl-btn"
                  onClick={handleLaunchAsProject}
                  title="Create a new project workspace from this note"
                >
                  <FolderPlus size={12} />
                  To Project
                </button>
                <button
                  type="button"
                  className="mini-ctrl-btn"
                  onClick={handleCopyNote}
                  title="Copy note to clipboard"
                >
                  <Copy size={12} />
                  {copiedId === openedNote.id ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  className="mini-ctrl-btn"
                  onClick={handleExportNote}
                  title="Download as Markdown (.md)"
                >
                  <Download size={12} />
                  Export
                </button>
                <button
                  type="button"
                  className="os-icon-btn"
                  onClick={() => setOpenNoteId(null)}
                  aria-label="Close note"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <input
              className="notion-title-input"
              style={{ fontSize: '24px' }}
              value={openedNote.title}
              onChange={(e) => updateNote(openedNote.id, { title: e.target.value })}
              placeholder="Note title"
            />

            {/* Tags Row */}
            <form
              onSubmit={handleAddTag}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}
            >
              {(openedNote.tags ?? []).map((tag) => (
                <span key={tag} className="note-tag-pill">
                  #{tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    style={{ background: 'none', border: 0, padding: 0, display: 'grid', placeItems: 'center' }}
                    aria-label={`Remove tag ${tag}`}
                  >
                    <X size={10} />
                  </button>
                </span>
              ))}
              <input
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                placeholder="+ Add #tag (Enter)"
                style={{
                  width: '140px',
                  height: '24px',
                  padding: '0 8px',
                  borderRadius: '999px',
                  border: '1px solid var(--border-subtle)',
                  background: 'rgba(255, 255, 255, 0.025)',
                  fontSize: '11px',
                  outline: 'none',
                }}
              />
            </form>

            <RichNoteEditor
              noteId={openedNote.id}
              initialBody={openedNote.body}
              initialHtml={openedNote.richHtml}
              onChange={(html, plainText) =>
                updateNote(openedNote.id, { richHtml: html, body: plainText })
              }
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <button
                  type="button"
                  className="os-btn"
                  style={{ color: 'var(--rose)', borderColor: 'rgba(248, 113, 113, 0.28)' }}
                  onClick={() => {
                    deleteNote(openedNote.id)
                    setOpenNoteId(null)
                  }}
                >
                  <Trash2 size={13} />
                  Delete Note
                </button>
                <span
                  className="tabular"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--text-muted)' }}
                >
                  {openedWords} words · {openedNote.body.length} chars · {readMins} min read · {openedNote.updatedAt}
                </span>
              </div>
              <button
                type="button"
                className="os-btn os-btn-primary"
                onClick={() => setOpenNoteId(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
