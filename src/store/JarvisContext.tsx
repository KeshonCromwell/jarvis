import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { DASHBOARD_WIDGET_CATALOG, FRESH_JARVIS_STATE } from '../data/sampleData'
import {
  clearSupabaseConfig,
  fetchCloudStateRow,
  getSupabaseClient,
  getSupabaseConfig,
  saveSupabaseConfig,
  subscribeToCloudState,
  upsertCloudStateRow,
  type CloudStateRow,
} from '../utils/supabaseSync'
import { getQuarterKey, getTodayIso, getWeekQuarterKey, getWeekStartIso } from '../utils/taskDates'
import {
  clearJarvisState,
  loadJarvisState,
  normalizeJarvisState,
  saveJarvisState,
} from './storage'
import { JarvisContext } from './useJarvis'
import type {
  AccountTransaction,
  AiMemoryEntry,
  BankAccount,
  BillItem,
  CloudSyncInfo,
  DashboardWidgetConfig,
  FitnessProfile,
  JarvisSettings,
  JarvisState,
  MealEntry,
  NavSectionId,
  NoteEntry,
  NutritionTargets,
  PriorityItem,
  ProjectTask,
  ProjectTaskColumn,
  ProjectWorkspace,
  ResponsibilityItem,
  SavingsGoal,
  WidgetId,
  WidgetSize,
  WorkoutEntry,
  WorkoutLog,
} from '../types/jarvis'

function serializeSyncContent(state: JarvisState): string {
  const rest = { ...state }
  delete (rest as Partial<JarvisState>).activeSection
  return JSON.stringify(rest)
}

export function JarvisProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<JarvisState>(() => loadJarvisState())
  const [configRevision, setConfigRevision] = useState(0)

  const initialCfg = getSupabaseConfig()
  const [cloudSync, setCloudSync] = useState<CloudSyncInfo>({
    configured: Boolean(initialCfg),
    fromEnv: Boolean(initialCfg?.fromEnv),
    userId: null,
    userEmail: null,
    status: 'local-only',
    lastSyncedAt: null,
    error: null,
  })

  const stateRef = useRef<JarvisState>(state)
  const skipNextPushRef = useRef(false)
  const lastCloudUpdatedAtRef = useRef<string | null>(null)
  const lastPushedSnapshotRef = useRef<string>(serializeSyncContent(state))

  useEffect(() => {
    stateRef.current = state
  }, [state])

  const applyRemoteRow = useCallback((row: CloudStateRow) => {
    if (lastCloudUpdatedAtRef.current) {
      const remoteMs = Date.parse(row.updatedAt)
      const localMs = Date.parse(lastCloudUpdatedAtRef.current)
      if (
        row.updatedAt === lastCloudUpdatedAtRef.current ||
        (!Number.isNaN(remoteMs) && !Number.isNaN(localMs) && remoteMs <= localMs)
      ) {
        return
      }
    }
    lastCloudUpdatedAtRef.current = row.updatedAt
    skipNextPushRef.current = true
    setState((prev) => {
      const normalized = normalizeJarvisState({
        ...row.stateJson,
        activeSection: prev.activeSection,
      })
      lastPushedSnapshotRef.current = serializeSyncContent(normalized)
      return normalized
    })
    setCloudSync((prev) => ({
      ...prev,
      status: 'synced',
      lastSyncedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      error: null,
    }))
  }, [])

  // Bootstrap Supabase auth session + initial pull + Realtime subscription
  useEffect(() => {
    const cfg = getSupabaseConfig()
    const client = getSupabaseClient()

    if (!cfg || !client) {
      return
    }

    let unsubscribeRealtime: (() => void) | null = null
    let cancelled = false

    async function hydrateUserSession(userId: string, userEmail: string | null) {
      if (!client || cancelled) return
      setCloudSync((prev) => ({
        ...prev,
        configured: true,
        fromEnv: cfg!.fromEnv,
        userId,
        userEmail,
        status: 'connecting',
        error: null,
      }))

      const { row, error } = await fetchCloudStateRow(client, userId)
      if (cancelled) return

      if (error) {
        setCloudSync((prev) => ({
          ...prev,
          status: 'error',
          error,
        }))
        return
      }

      if (row) {
        applyRemoteRow(row)
      } else {
        // First sign-in with no cloud data yet: upload current local state
        const ts = new Date().toISOString()
        lastCloudUpdatedAtRef.current = ts
        const pushRes = await upsertCloudStateRow(client, userId, stateRef.current, ts)
        if (cancelled) return
        if (pushRes.error) {
          setCloudSync((prev) => ({ ...prev, status: 'error', error: pushRes.error ?? null }))
        } else {
          lastPushedSnapshotRef.current = serializeSyncContent(stateRef.current)
          setCloudSync((prev) => ({
            ...prev,
            status: 'synced',
            lastSyncedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            error: null,
          }))
        }
      }

      unsubscribeRealtime?.()
      unsubscribeRealtime = subscribeToCloudState(client, userId, (remoteRow) => {
        if (!cancelled) applyRemoteRow(remoteRow)
      })
    }

    client.auth.getSession().then(({ data }) => {
      if (cancelled) return
      const sessionUser = data.session?.user
      if (sessionUser) {
        void hydrateUserSession(sessionUser.id, sessionUser.email ?? null)
      } else {
        setCloudSync({
          configured: true,
          fromEnv: cfg.fromEnv,
          userId: null,
          userEmail: null,
          status: 'local-only',
          lastSyncedAt: null,
          error: null,
        })
      }
    })

    const { data: authSub } = client.auth.onAuthStateChange((_event, session) => {
      if (cancelled) return
      const u = session?.user
      if (u) {
        void hydrateUserSession(u.id, u.email ?? null)
      } else {
        unsubscribeRealtime?.()
        unsubscribeRealtime = null
        lastCloudUpdatedAtRef.current = null
        setCloudSync({
          configured: true,
          fromEnv: cfg.fromEnv,
          userId: null,
          userEmail: null,
          status: 'local-only',
          lastSyncedAt: null,
          error: null,
        })
      }
    })

    return () => {
      cancelled = true
      unsubscribeRealtime?.()
      authSub.subscription.unsubscribe()
    }
  }, [configRevision, applyRemoteRow])

  // Pull latest cloud state whenever waking mobile app or returning to tab
  useEffect(() => {
    if (!cloudSync.userId) return
    const activeUserId = cloudSync.userId
    function handleResume() {
      if (document.visibilityState !== 'visible') return
      if (serializeSyncContent(stateRef.current) !== lastPushedSnapshotRef.current) {
        return
      }
      const client = getSupabaseClient()
      if (!client) return
      void fetchCloudStateRow(client, activeUserId).then(({ row }) => {
        if (row && serializeSyncContent(stateRef.current) === lastPushedSnapshotRef.current) {
          applyRemoteRow(row)
        }
      })
    }
    document.addEventListener('visibilitychange', handleResume)
    window.addEventListener('focus', handleResume)
    return () => {
      document.removeEventListener('visibilitychange', handleResume)
      window.removeEventListener('focus', handleResume)
    }
  }, [cloudSync.userId, applyRemoteRow])

  // Save locally + debounced cloud push when signed in
  useEffect(() => {
    saveJarvisState(state)

    if (skipNextPushRef.current) {
      skipNextPushRef.current = false
      return
    }

    const activeUserId = cloudSync.userId
    if (!activeUserId) return

    const contentSnapshot = serializeSyncContent(state)
    if (contentSnapshot === lastPushedSnapshotRef.current) {
      return
    }

    const timer = window.setTimeout(async () => {
      const client = getSupabaseClient()
      if (!client) return
      setCloudSync((prev) => ({ ...prev, status: 'syncing', error: null }))
      const ts = new Date().toISOString()
      lastCloudUpdatedAtRef.current = ts
      const res = await upsertCloudStateRow(client, activeUserId, stateRef.current, ts)
      if (res.error) {
        setCloudSync((prev) => ({ ...prev, status: 'error', error: res.error ?? null }))
      } else {
        lastPushedSnapshotRef.current = serializeSyncContent(stateRef.current)
        setCloudSync((prev) => ({
          ...prev,
          status: 'synced',
          lastSyncedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          error: null,
        }))
      }
    }, 600)

    return () => window.clearTimeout(timer)
  }, [state, cloudSync.userId])

  function setActiveSection(section: NavSectionId) {
    setState((prev) => ({ ...prev, activeSection: section }))
  }

  function updateSettings(patch: Partial<JarvisSettings>) {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }))
  }

  function toggleWidgetVisibility(id: WidgetId) {
    setState((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)),
    }))
  }

  function setWidgetSize(id: WidgetId, size: WidgetSize) {
    setState((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) => (w.id === id ? { ...w, size } : w)),
    }))
  }

  function moveWidget(id: WidgetId, direction: 'up' | 'down') {
    setState((prev) => {
      const sorted = [...prev.widgets].sort((a, b) => a.order - b.order)
      const index = sorted.findIndex((w) => w.id === id)
      if (index === -1) return prev
      const targetIndex = direction === 'up' ? index - 1 : index + 1
      if (targetIndex < 0 || targetIndex >= sorted.length) return prev

      const next = [...sorted]
      const [moved] = next.splice(index, 1)
      next.splice(targetIndex, 0, moved)

      const reindexed: DashboardWidgetConfig[] = next.map((w, idx) => ({
        ...w,
        order: idx,
      }))

      return { ...prev, widgets: reindexed }
    })
  }

  function resetWidgetLayout() {
    setState((prev) => ({
      ...prev,
      widgets: FRESH_JARVIS_STATE.widgets,
    }))
  }

  function addDashboardWidget(id: WidgetId) {
    const meta = DASHBOARD_WIDGET_CATALOG.find((item) => item.id === id)
    if (!meta) return
    setState((prev) => {
      const existing = prev.widgets.find((w) => w.id === id)
      if (existing) {
        return {
          ...prev,
          widgets: prev.widgets.map((w) =>
            w.id === id ? { ...w, visible: true } : w
          ),
        }
      }
      const nextOrder =
        prev.widgets.reduce((max, w) => Math.max(max, w.order), -1) + 1
      return {
        ...prev,
        widgets: [
          ...prev.widgets,
          {
            id: meta.id,
            title: meta.title,
            visible: true,
            size: meta.defaultSize,
            order: nextOrder,
          },
        ],
      }
    })
  }

  function removeDashboardWidget(id: WidgetId) {
    setState((prev) => {
      const remaining = prev.widgets
        .filter((w) => w.id !== id)
        .sort((a, b) => a.order - b.order)
        .map((w, idx) => ({ ...w, order: idx }))
      return { ...prev, widgets: remaining }
    })
  }

  function updateAccountBalance(accountId: string, balance: number, accountLastFour?: string) {
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((acc) =>
        acc.id === accountId
          ? {
              ...acc,
              balance: Math.max(0, balance),
              ...(accountLastFour !== undefined ? { accountLastFour } : {}),
              lastUpdated: 'Updated just now',
            }
          : acc
      ),
    }))
  }

  function addAccount(account: Omit<BankAccount, 'id' | 'lastUpdated'>) {
    const newAccount: BankAccount = {
      ...account,
      id: `acc-${Date.now()}`,
      lastUpdated: 'Added just now',
    }
    setState((prev) => ({
      ...prev,
      accounts: [...prev.accounts, newAccount],
    }))
  }

  function deleteAccount(accountId: string) {
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.filter((a) => a.id !== accountId),
      transactions: prev.transactions.filter((t) => t.accountId !== accountId),
    }))
  }

  function addTransaction(
    tx: Omit<AccountTransaction, 'id' | 'appliedToBalance'>,
    applyToBalance: boolean
  ) {
    const cleanAmount = Math.max(0, tx.amount)
    const entry: AccountTransaction = {
      ...tx,
      amount: cleanAmount,
      id: `tx-${Date.now()}`,
      appliedToBalance: applyToBalance,
    }

    setState((prev) => {
      const nextAccounts = applyToBalance
        ? prev.accounts.map((acc) => {
            if (acc.id !== tx.accountId) return acc
            const delta = tx.direction === 'in' ? cleanAmount : -cleanAmount
            return {
              ...acc,
              balance: Math.max(0, acc.balance + delta),
              lastUpdated: 'Updated just now',
            }
          })
        : prev.accounts

      const nextSpending =
        applyToBalance && tx.direction === 'out'
          ? prev.monthlySpending + cleanAmount
          : prev.monthlySpending

      return {
        ...prev,
        accounts: nextAccounts,
        monthlySpending: nextSpending,
        transactions: [entry, ...prev.transactions],
      }
    })
  }

  function updateTransaction(
    txId: string,
    patch: Partial<Omit<AccountTransaction, 'id' | 'accountId' | 'appliedToBalance'>>
  ) {
    setState((prev) => {
      const oldTx = prev.transactions.find((t) => t.id === txId)
      if (!oldTx) return prev

      const nextTx: AccountTransaction = {
        ...oldTx,
        ...patch,
        amount:
          patch.amount !== undefined ? Math.max(0, patch.amount) : oldTx.amount,
      }

      const oldDelta = oldTx.direction === 'in' ? oldTx.amount : -oldTx.amount
      const nextDelta = nextTx.direction === 'in' ? nextTx.amount : -nextTx.amount
      const netBalanceDiff = nextDelta - oldDelta

      const nextAccounts = oldTx.appliedToBalance
        ? prev.accounts.map((acc) =>
            acc.id === oldTx.accountId
              ? {
                  ...acc,
                  balance: Math.max(0, acc.balance + netBalanceDiff),
                  lastUpdated: 'Updated just now',
                }
              : acc
          )
        : prev.accounts

      const oldSpend = oldTx.appliedToBalance && oldTx.direction === 'out' ? oldTx.amount : 0
      const nextSpend = oldTx.appliedToBalance && nextTx.direction === 'out' ? nextTx.amount : 0
      const nextSpending = Math.max(0, prev.monthlySpending - oldSpend + nextSpend)

      return {
        ...prev,
        accounts: nextAccounts,
        monthlySpending: nextSpending,
        transactions: prev.transactions.map((t) => (t.id === txId ? nextTx : t)),
      }
    })
  }

  function deleteTransaction(txId: string) {
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === txId)
      if (!target) return prev

      const nextAccounts = target.appliedToBalance
        ? prev.accounts.map((acc) => {
            if (acc.id !== target.accountId) return acc
            const reverseDelta = target.direction === 'in' ? -target.amount : target.amount
            return {
              ...acc,
              balance: Math.max(0, acc.balance + reverseDelta),
              lastUpdated: 'Updated just now',
            }
          })
        : prev.accounts

      const nextSpending =
        target.appliedToBalance && target.direction === 'out'
          ? Math.max(0, prev.monthlySpending - target.amount)
          : prev.monthlySpending

      return {
        ...prev,
        accounts: nextAccounts,
        monthlySpending: nextSpending,
        transactions: prev.transactions.filter((t) => t.id !== txId),
      }
    })
  }

  function getCurrentMonthKey(): string {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  }

  function addBill(bill: Omit<BillItem, 'id' | 'paidThisCycle'>) {
    const currentMonthKey = getCurrentMonthKey()
    const autoPaid = Boolean(bill.autopay)
    const initialMonths: Record<string, boolean> = { ...(bill.paidMonths ?? {}) }
    if (autoPaid) {
      initialMonths[currentMonthKey] = true
    }

    const newBill: BillItem = {
      ...bill,
      isRecurring: bill.isRecurring ?? bill.frequency !== 'One-Time',
      isVariableAmount: Boolean(bill.isVariableAmount),
      amount: Math.max(0, bill.amount),
      monthlyAmounts: {
        ...(bill.monthlyAmounts ?? {}),
        [currentMonthKey]: Math.max(0, bill.amount),
      },
      id: `bill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      paidThisCycle: autoPaid,
      paidMonths: initialMonths,
      paidAmounts: autoPaid ? { [currentMonthKey]: Math.max(0, bill.amount) } : {},
    }
    setState((prev) => ({
      ...prev,
      bills: [...prev.bills, newBill],
    }))
  }

  function upsertBillFromEmail(data: {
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
    const normalizedAmount = Math.max(0, data.amount ?? 0)
    const dueIso = data.dueDate || getTodayIso()
    const targetKey = dueIso.slice(0, 7)
    const currentMonthKey = getCurrentMonthKey()
    const senderRaw = (data.sender ?? '').trim()
    const senderEmailMatch = senderRaw.match(/<([^>]+@[^>]+)>/)
    const cleanSenderEmail = (senderEmailMatch ? senderEmailMatch[1] : senderRaw).toLowerCase()

    setState((prev) => {
      const matchedIndex = prev.bills.findIndex((b) => {
        if (data.preferredBillId && data.preferredBillId !== 'auto' && data.preferredBillId !== 'new') {
          return b.id === data.preferredBillId
        }
        if (data.preferredBillId === 'new') return false

        if (b.emailSenderFilter && senderRaw) {
          const filterLower = b.emailSenderFilter.toLowerCase().trim()
          if (
            senderRaw.toLowerCase().includes(filterLower) ||
            cleanSenderEmail.includes(filterLower)
          ) {
            return true
          }
        }
        const billNameLower = b.name.toLowerCase().trim()
        const incomingLower = cleanName.toLowerCase()
        if (billNameLower === incomingLower) return true
        if (
          billNameLower.length >= 4 &&
          incomingLower.length >= 4 &&
          (billNameLower.includes(incomingLower) || incomingLower.includes(billNameLower))
        ) {
          return true
        }
        return false
      })

      if (matchedIndex !== -1) {
        const existing = prev.bills[matchedIndex]
        const resolvedAmount =
          data.amount !== null && data.amount !== undefined
            ? normalizedAmount
            : existing.monthlyAmounts?.[targetKey] ?? existing.amount
        const alreadyPaid = existing.paidAmounts?.[targetKey] ?? 0
        const nextPaidFlag =
          existing.paidMonths && targetKey in existing.paidMonths
            ? alreadyPaid >= resolvedAmount && resolvedAmount > 0
            : Boolean(existing.autopay)

        const updatedBill: BillItem = {
          ...existing,
          isVariableAmount: true,
          amount: targetKey >= currentMonthKey ? resolvedAmount : existing.amount,
          dueDate: dueIso,
          pastDueAmount: data.pastDueAmount ?? existing.pastDueAmount ?? undefined,
          minimumDue: data.minimumDue ?? existing.minimumDue ?? undefined,
          emailSenderFilter: existing.emailSenderFilter || cleanSenderEmail || senderRaw || undefined,
          monthlyAmounts: {
            ...(existing.monthlyAmounts ?? {}),
            [targetKey]: resolvedAmount,
          },
          paidMonths: {
            ...(existing.paidMonths ?? {}),
            [targetKey]: nextPaidFlag,
          },
        }
        return {
          ...prev,
          bills: prev.bills.map((b, idx) => (idx === matchedIndex ? updatedBill : b)),
        }
      }

      const newBill: BillItem = {
        id: `bill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        category: data.category || 'Utility',
        amount: normalizedAmount,
        pastDueAmount: data.pastDueAmount ?? undefined,
        minimumDue: data.minimumDue ?? undefined,
        dueDate: dueIso,
        frequency: 'Monthly',
        isRecurring: true,
        isVariableAmount: true,
        emailSenderFilter: cleanSenderEmail || senderRaw || undefined,
        autopay: false,
        paidThisCycle: false,
        monthlyAmounts: {
          [targetKey]: normalizedAmount,
        },
        paidMonths: {},
        paidAmounts: {},
      }
      return {
        ...prev,
        bills: [...prev.bills, newBill],
      }
    })
  }

  function updateBill(billId: string, patch: Partial<Omit<BillItem, 'id'>>) {
    const currentMonthKey = getCurrentMonthKey()
    setState((prev) => ({
      ...prev,
      bills: prev.bills.map((b) => {
        if (b.id !== billId) return b
        const nextAutopay = patch.autopay !== undefined ? patch.autopay : b.autopay
        const nextMonths = { ...(b.paidMonths ?? {}), ...(patch.paidMonths ?? {}) }
        const nextAmounts = { ...(b.monthlyAmounts ?? {}), ...(patch.monthlyAmounts ?? {}) }
        let nextPaidCycle = patch.paidThisCycle !== undefined ? patch.paidThisCycle : b.paidThisCycle
        if (patch.autopay === true) {
          nextMonths[currentMonthKey] = true
          nextPaidCycle = true
        }
        const resolvedAmount =
          patch.amount !== undefined ? Math.max(0, patch.amount) : b.amount
        if (patch.amount !== undefined && !b.isVariableAmount && patch.isVariableAmount !== true) {
          nextAmounts[currentMonthKey] = resolvedAmount
        }
        return {
          ...b,
          ...patch,
          autopay: nextAutopay,
          paidThisCycle: nextPaidCycle,
          paidMonths: nextMonths,
          monthlyAmounts: nextAmounts,
          amount: resolvedAmount,
        }
      }),
    }))
  }

  function setBillAmountForMonth(billId: string, monthKey: string, amount: number) {
    const safeAmount = Math.max(0, amount)
    const currentMonthKey = getCurrentMonthKey()
    setState((prev) => ({
      ...prev,
      bills: prev.bills.map((b) => {
        if (b.id !== billId) return b
        const alreadyPaid = b.paidAmounts?.[monthKey] ?? 0
        const nextPaidFlag =
          b.paidMonths && monthKey in b.paidMonths
            ? alreadyPaid >= safeAmount && safeAmount > 0
            : Boolean(b.autopay)
        return {
          ...b,
          // Keep bill.amount synced with the latest entered amount so future months start with this baseline
          amount: monthKey >= currentMonthKey ? safeAmount : b.amount,
          monthlyAmounts: {
            ...(b.monthlyAmounts ?? {}),
            [monthKey]: safeAmount,
          },
          paidMonths: {
            ...(b.paidMonths ?? {}),
            [monthKey]: nextPaidFlag,
          },
        }
      }),
    }))
  }

  function logBillPayment(
    billId: string,
    paymentAmount: number,
    monthKey = getCurrentMonthKey()
  ) {
    const safePayment = Math.max(0, Math.round(paymentAmount * 100) / 100)
    if (safePayment <= 0) return
    const currentMonthKey = getCurrentMonthKey()
    setState((prev) => ({
      ...prev,
      bills: prev.bills.map((b) => {
        if (b.id !== billId) return b
        const total =
          typeof b.monthlyAmounts?.[monthKey] === 'number'
            ? Math.max(0, b.monthlyAmounts[monthKey])
            : Math.max(0, b.amount)
        const existingPaid = b.paidAmounts?.[monthKey] ?? 0
        const nextPaidAmt = Math.min(
          total > 0 ? total : existingPaid + safePayment,
          Math.round((existingPaid + safePayment) * 100) / 100
        )
        const fullyPaid = total > 0 ? nextPaidAmt >= total : true
        const nextPastDue =
          typeof b.pastDueAmount === 'number' && b.pastDueAmount > 0
            ? Math.max(0, Math.round((b.pastDueAmount - safePayment) * 100) / 100)
            : b.pastDueAmount

        return {
          ...b,
          pastDueAmount: fullyPaid ? 0 : nextPastDue,
          paidThisCycle: monthKey === currentMonthKey ? fullyPaid : b.paidThisCycle,
          paidAmounts: {
            ...(b.paidAmounts ?? {}),
            [monthKey]: nextPaidAmt,
          },
          paidMonths: {
            ...(b.paidMonths ?? {}),
            [monthKey]: fullyPaid,
          },
        }
      }),
    }))
  }

  function toggleBillPaid(billId: string) {
    const currentMonthKey = getCurrentMonthKey()
    setState((prev) => ({
      ...prev,
      bills: prev.bills.map((b) => {
        if (b.id !== billId) return b
        const isRecurring = b.isRecurring ?? b.frequency !== 'One-Time'
        const currentlyPaid =
          b.paidMonths && currentMonthKey in b.paidMonths
            ? Boolean(b.paidMonths[currentMonthKey])
            : isRecurring
            ? Boolean(b.autopay)
            : b.paidThisCycle
        const nextPaid = !currentlyPaid
        const cycleTotal =
          typeof b.monthlyAmounts?.[currentMonthKey] === 'number'
            ? Math.max(0, b.monthlyAmounts[currentMonthKey])
            : Math.max(0, b.amount)
        return {
          ...b,
          pastDueAmount: nextPaid ? 0 : b.pastDueAmount,
          paidThisCycle: nextPaid,
          paidAmounts: {
            ...(b.paidAmounts ?? {}),
            [currentMonthKey]: nextPaid ? cycleTotal : 0,
          },
          paidMonths: {
            ...(b.paidMonths ?? {}),
            [currentMonthKey]: nextPaid,
          },
        }
      }),
    }))
  }

  function toggleBillMonthPaid(billId: string, monthKey: string) {
    const currentMonthKey = getCurrentMonthKey()
    setState((prev) => ({
      ...prev,
      bills: prev.bills.map((b) => {
        if (b.id !== billId) return b
        const isRecurring = b.isRecurring ?? b.frequency !== 'One-Time'
        const startKey = b.dueDate ? b.dueDate.slice(0, 7) : currentMonthKey
        const currentlyPaid =
          b.paidMonths && monthKey in b.paidMonths
            ? Boolean(b.paidMonths[monthKey])
            : isRecurring && b.autopay && monthKey >= startKey && monthKey <= currentMonthKey
        const nextVal = !currentlyPaid
        return {
          ...b,
          paidThisCycle: monthKey === currentMonthKey ? nextVal : b.paidThisCycle,
          paidMonths: {
            ...(b.paidMonths ?? {}),
            [monthKey]: nextVal,
          },
        }
      }),
    }))
  }

  function deleteBill(billId: string) {
    setState((prev) => ({
      ...prev,
      bills: prev.bills.filter((b) => b.id !== billId),
    }))
  }

  function updateMonthlySpending(spending: number, budget?: number) {
    setState((prev) => ({
      ...prev,
      monthlySpending: Math.max(0, spending),
      monthlyBudget: budget !== undefined ? Math.max(0, budget) : prev.monthlyBudget,
    }))
  }

  function updateNetWorthExtras(assets: number, liabilities: number) {
    setState((prev) => ({
      ...prev,
      estimatedAssetsValue: Math.max(0, assets),
      estimatedLiabilities: Math.max(0, liabilities),
    }))
  }

  function saveSavingsGoal(goal: Omit<SavingsGoal, 'id' | 'status'> & { id?: string }) {
    const computedStatus: SavingsGoal['status'] =
      goal.currentAmount >= goal.targetAmount ? 'completed' : 'active'

    setState((prev) => {
      if (goal.id) {
        return {
          ...prev,
          savingsGoals: prev.savingsGoals.map((g) =>
            g.id === goal.id
              ? { ...g, ...goal, id: goal.id, status: computedStatus }
              : g
          ),
        }
      }

      const created: SavingsGoal = {
        ...goal,
        id: `goal-${Date.now()}`,
        status: computedStatus,
      }
      return {
        ...prev,
        savingsGoals: [created, ...prev.savingsGoals],
      }
    })
  }

  function deleteSavingsGoal(goalId: string) {
    setState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.filter((g) => g.id !== goalId),
    }))
  }

  function togglePriority(priorityId: string) {
    setState((prev) => ({
      ...prev,
      priorities: prev.priorities.map((p) =>
        p.id === priorityId ? { ...p, completed: !p.completed } : p
      ),
    }))
  }

  function addPriority(
    title: string,
    domain: PriorityItem['domain'],
    scope: PriorityItem['scope'],
    isMajor: boolean,
    dateIso?: string,
    options?: {
      weekStartIso?: string
      quarterKey?: string
      linkedQuarterId?: string
      linkedWeekId?: string
    }
  ) {
    const trimmed = title.trim()
    if (!trimmed) return
    const localToday = getTodayIso()
    const targetDateIso = scope === 'daily' ? dateIso ?? localToday : undefined
    const targetWeekStart =
      scope === 'weekly'
        ? options?.weekStartIso ?? getWeekStartIso(dateIso ?? localToday)
        : targetDateIso
          ? getWeekStartIso(targetDateIso)
          : undefined
    const targetQuarterKey =
      options?.quarterKey ??
      (targetWeekStart
        ? getWeekQuarterKey(targetWeekStart)
        : getQuarterKey(localToday))

    const item: PriorityItem = {
      id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: trimmed,
      domain,
      scope,
      isMajor,
      completed: false,
      dateIso: targetDateIso,
      weekStartIso: scope === 'weekly' ? targetWeekStart : undefined,
      quarterKey: targetQuarterKey,
      linkedQuarterId: options?.linkedQuarterId,
      linkedWeekId: options?.linkedWeekId,
      dueLabel: scope === 'weekly' ? 'Weekly focus' : undefined,
    }
    setState((prev) => ({
      ...prev,
      priorities: [...prev.priorities, item],
    }))
  }

  function updatePriority(
    priorityId: string,
    patch: Partial<Omit<PriorityItem, 'id'>>
  ) {
    setState((prev) => ({
      ...prev,
      priorities: prev.priorities.map((p) =>
        p.id === priorityId ? { ...p, ...patch } : p
      ),
    }))
  }

  function deletePriority(priorityId: string) {
    setState((prev) => ({
      ...prev,
      priorities: prev.priorities.filter((p) => p.id !== priorityId),
    }))
  }

  function markResponsibilityReviewed(id: string) {
    setState((prev) => ({
      ...prev,
      responsibilities: prev.responsibilities.map((r) =>
        r.id === id
          ? { ...r, status: r.status === 'reviewed' ? 'upcoming' : 'reviewed' }
          : r
      ),
    }))
  }

  function addResponsibility(item: Omit<ResponsibilityItem, 'id'>) {
    setState((prev) => ({
      ...prev,
      responsibilities: [
        ...prev.responsibilities,
        { ...item, id: `resp-${Date.now()}` },
      ],
    }))
  }

  function deleteResponsibility(id: string) {
    setState((prev) => ({
      ...prev,
      responsibilities: prev.responsibilities.filter((r) => r.id !== id),
    }))
  }

  function addNote(note: Omit<NoteEntry, 'id' | 'updatedAt'>): string {
    const id = `note-${Date.now()}`
    setState((prev) => ({
      ...prev,
      notes: [
        { ...note, id, updatedAt: 'Just now' },
        ...prev.notes,
      ],
    }))
    return id
  }

  function updateNote(
    id: string,
    patch: Partial<Omit<NoteEntry, 'id' | 'updatedAt'>>
  ) {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === id ? { ...n, ...patch, updatedAt: 'Saved just now' } : n
      ),
    }))
  }

  function deleteNote(id: string) {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== id),
    }))
  }

  function addProject(
    project: Omit<
      ProjectWorkspace,
      'id' | 'boardTasks' | 'milestones' | 'projectNotes' | 'links'
    >
  ): string {
    const id = `proj-${Date.now()}`
    const created: ProjectWorkspace = {
      ...project,
      id,
      boardTasks: [],
      milestones: [],
      projectNotes: [],
      links: [],
    }
    setState((prev) => ({
      ...prev,
      projects: [created, ...prev.projects],
    }))
    return id
  }

  function updateProject(id: string, patch: Partial<Omit<ProjectWorkspace, 'id'>>) {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }))
  }

  function updateProjectProgress(id: string, progress: number) {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === id ? { ...p, progress: Math.max(0, Math.min(100, progress)) } : p
      ),
    }))
  }

  function deleteProject(id: string) {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p.id !== id),
    }))
  }

  function addProjectTask(projectId: string, title: string, column: ProjectTaskColumn) {
    const trimmed = title.trim()
    if (!trimmed) return
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              boardTasks: [
                ...p.boardTasks,
                {
                  id: `pt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  title: trimmed,
                  notes: '',
                  column,
                },
              ],
            }
          : p
      ),
    }))
  }

  function updateProjectTask(
    projectId: string,
    taskId: string,
    patch: Partial<Omit<ProjectTask, 'id'>>
  ) {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              boardTasks: p.boardTasks.map((t) =>
                t.id === taskId ? { ...t, ...patch } : t
              ),
            }
          : p
      ),
    }))
  }

  function moveProjectTask(projectId: string, taskId: string, column: ProjectTaskColumn) {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              boardTasks: p.boardTasks.map((t) =>
                t.id === taskId ? { ...t, column } : t
              ),
            }
          : p
      ),
    }))
  }

  function deleteProjectTask(projectId: string, taskId: string) {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? { ...p, boardTasks: p.boardTasks.filter((t) => t.id !== taskId) }
          : p
      ),
    }))
  }

  function addProjectMilestone(projectId: string, title: string, targetDate?: string) {
    const trimmed = title.trim()
    if (!trimmed) return
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: [
                ...p.milestones,
                {
                  id: `pm-${Date.now()}`,
                  title: trimmed,
                  targetDate: targetDate?.trim() || undefined,
                  completed: false,
                },
              ],
            }
          : p
      ),
    }))
  }

  function toggleProjectMilestone(projectId: string, milestoneId: string) {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: p.milestones.map((m) =>
                m.id === milestoneId ? { ...m, completed: !m.completed } : m
              ),
            }
          : p
      ),
    }))
  }

  function dismissProjectMilestone(projectId: string, milestoneId: string) {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: p.milestones.map((m) =>
                m.id === milestoneId ? { ...m, radarDismissed: true } : m
              ),
            }
          : p
      ),
    }))
  }

  function deleteProjectMilestone(projectId: string, milestoneId: string) {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? { ...p, milestones: p.milestones.filter((m) => m.id !== milestoneId) }
          : p
      ),
    }))
  }

  function addProjectNote(projectId: string, title: string, content: string): string {
    const noteId = `pn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              projectNotes: [
                {
                  id: noteId,
                  title: title.trim() || 'Untitled Page',
                  content: content,
                  updatedAt: 'Just now',
                },
                ...p.projectNotes,
              ],
            }
          : p
      ),
    }))
    return noteId
  }

  function updateProjectNote(
    projectId: string,
    noteId: string,
    patch: { title?: string; content?: string }
  ) {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              projectNotes: p.projectNotes.map((n) =>
                n.id === noteId
                  ? { ...n, ...patch, updatedAt: 'Saved just now' }
                  : n
              ),
            }
          : p
      ),
    }))
  }

  function deleteProjectNote(projectId: string, noteId: string) {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? { ...p, projectNotes: p.projectNotes.filter((n) => n.id !== noteId) }
          : p
      ),
    }))
  }

  function addProjectLink(projectId: string, label: string, url: string) {
    if (!label.trim() || !url.trim()) return
    const safeUrl = url.trim().match(/^https?:\/\//i) ? url.trim() : `https://${url.trim()}`
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              links: [
                ...p.links,
                { id: `pl-${Date.now()}`, label: label.trim(), url: safeUrl },
              ],
            }
          : p
      ),
    }))
  }

  function deleteProjectLink(projectId: string, linkId: string) {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? { ...p, links: p.links.filter((l) => l.id !== linkId) }
          : p
      ),
    }))
  }

  function addEquipment(label: string) {
    const trimmed = label.trim()
    if (!trimmed) return
    setState((prev) =>
      prev.equipment.some((e) => e.toLowerCase() === trimmed.toLowerCase())
        ? prev
        : { ...prev, equipment: [...prev.equipment, trimmed] }
    )
  }

  function removeEquipment(label: string) {
    setState((prev) => ({
      ...prev,
      equipment: prev.equipment.filter((e) => e !== label),
    }))
  }

  function updateFitnessProfile(patch: Partial<FitnessProfile>) {
    setState((prev) => ({
      ...prev,
      fitnessProfile: { ...prev.fitnessProfile, ...patch },
    }))
  }

  function addWeightLog(weightLbs: number, dateIso?: string) {
    if (weightLbs <= 0) return
    const targetIso = dateIso ?? getTodayIso()
    setState((prev) => ({
      ...prev,
      fitnessProfile: { ...prev.fitnessProfile, bodyweightLbs: weightLbs },
      weightLogs: [
        { id: `wl-${Date.now()}`, dateIso: targetIso, weightLbs },
        ...prev.weightLogs,
      ],
    }))
  }

  function deleteWeightLog(id: string) {
    setState((prev) => ({
      ...prev,
      weightLogs: prev.weightLogs.filter((w) => w.id !== id),
    }))
  }

  function addWorkout(workout: Omit<WorkoutEntry, 'id'>) {
    setState((prev) => ({
      ...prev,
      workouts: [
        ...prev.workouts,
        { ...workout, id: `wo-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` },
      ],
    }))
  }

  function updateWorkout(id: string, patch: Partial<Omit<WorkoutEntry, 'id'>>) {
    setState((prev) => ({
      ...prev,
      workouts: prev.workouts.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }))
  }

  function setWorkoutsSplit(workouts: Omit<WorkoutEntry, 'id'>[]) {
    setState((prev) => ({
      ...prev,
      workouts: workouts.map((w, idx) => ({
        ...w,
        id: `wo-${Date.now()}-${idx}`,
      })),
    }))
  }

  function deleteWorkout(id: string) {
    setState((prev) => ({
      ...prev,
      workouts: prev.workouts.filter((w) => w.id !== id),
    }))
  }

  function addWorkoutLog(log: Omit<WorkoutLog, 'id'>) {
    setState((prev) => ({
      ...prev,
      workoutLogs: [{ ...log, id: `wlog-${Date.now()}` }, ...prev.workoutLogs],
      workouts: log.workoutId
        ? prev.workouts.map((w) =>
            w.id === log.workoutId ? { ...w, lastCompletedIso: log.dateIso } : w
          )
        : prev.workouts,
    }))
  }

  function deleteWorkoutLog(id: string) {
    setState((prev) => ({
      ...prev,
      workoutLogs: prev.workoutLogs.filter((l) => l.id !== id),
    }))
  }

  function updateNutritionTargets(targets: NutritionTargets) {
    setState((prev) => ({
      ...prev,
      nutritionTargets: targets,
    }))
  }

  function addMeal(meal: Omit<MealEntry, 'id'>): string {
    const id = `meal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`
    setState((prev) => ({
      ...prev,
      meals: [
        ...prev.meals,
        { ...meal, id, updatedAt: meal.updatedAt ?? 'Just now' },
      ],
    }))
    return id
  }

  function updateMeal(id: string, patch: Partial<Omit<MealEntry, 'id'>>) {
    setState((prev) => ({
      ...prev,
      meals: prev.meals.map((m) =>
        m.id === id ? { ...m, ...patch, updatedAt: 'Updated just now' } : m
      ),
    }))
  }

  function deleteMeal(id: string) {
    setState((prev) => ({
      ...prev,
      meals: prev.meals.filter((m) => m.id !== id),
    }))
  }

  function updatePillarScore(pillarId: string, score: number, consistencyDays?: number) {
    setState((prev) => ({
      ...prev,
      progressionPillars: prev.progressionPillars.map((p) =>
        p.id === pillarId
          ? {
              ...p,
              score: Math.max(0, Math.min(100, score)),
              consistencyDays:
                consistencyDays !== undefined ? Math.max(0, consistencyDays) : p.consistencyDays,
            }
          : p
      ),
    }))
  }

  function addAiMemory(
    fact: string,
    category: AiMemoryEntry['category'] = 'fact',
    source?: string
  ) {
    const clean = fact.trim()
    if (!clean) return
    const key = clean.toLowerCase()
    setState((prev) => {
      const existing = prev.aiMemories ?? []
      if (existing.some((m) => m.fact.toLowerCase() === key)) return prev
      const entry: AiMemoryEntry = {
        id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fact: clean,
        category,
        learnedAt: getTodayIso(),
        source,
      }
      return {
        ...prev,
        aiMemories: [entry, ...existing].slice(0, 60),
      }
    })
  }

  function deleteAiMemory(id: string) {
    setState((prev) => ({
      ...prev,
      aiMemories: (prev.aiMemories ?? []).filter((m) => m.id !== id),
    }))
  }

  function clearAiMemories() {
    setState((prev) => ({
      ...prev,
      aiMemories: [],
    }))
  }

  function importBackupJson(rawJson: string): { ok: boolean; error?: string } {
    try {
      const parsed = JSON.parse(rawJson) as Partial<JarvisState>
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: 'Invalid backup file format.' }
      }
      const restored = normalizeJarvisState(parsed)
      saveJarvisState(restored)
      setState(restored)
      return { ok: true }
    } catch {
      return { ok: false, error: 'Could not read JSON backup file.' }
    }
  }

  function resetAllData() {
    const fresh = clearJarvisState()
    setState(fresh)
  }

  function saveCloudConfig(url: string, anonKey: string): boolean {
    const ok = saveSupabaseConfig(url, anonKey)
    if (ok) {
      setCloudSync({
        configured: true,
        fromEnv: false,
        userId: null,
        userEmail: null,
        status: 'local-only',
        lastSyncedAt: null,
        error: null,
      })
      setConfigRevision((r) => r + 1)
    }
    return ok
  }

  function clearCloudConfig() {
    const client = getSupabaseClient()
    if (client) void client.auth.signOut()
    clearSupabaseConfig()
    lastCloudUpdatedAtRef.current = null
    setCloudSync({
      configured: false,
      fromEnv: false,
      userId: null,
      userEmail: null,
      status: 'local-only',
      lastSyncedAt: null,
      error: null,
    })
    setConfigRevision((r) => r + 1)
  }

  async function signInCloud(email: string, password: string) {
    const client = getSupabaseClient()
    if (!client) return { ok: false, error: 'Connect Supabase project URL and key first.' }
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
    if (error) return { ok: false, error: error.message }
    return { ok: true }
  }

  async function signUpCloud(email: string, password: string) {
    const client = getSupabaseClient()
    if (!client) return { ok: false, error: 'Connect Supabase project URL and key first.' }
    const { data, error } = await client.auth.signUp({ email: email.trim(), password })
    if (error) return { ok: false, error: error.message }
    if (!data.session) {
      return { ok: true, needsConfirmation: true }
    }
    return { ok: true }
  }

  async function signOutCloud() {
    const client = getSupabaseClient()
    if (client) await client.auth.signOut()
  }

  async function syncNow() {
    const client = getSupabaseClient()
    if (!client || !cloudSync.userId) return
    setCloudSync((prev) => ({ ...prev, status: 'syncing', error: null }))
    const ts = new Date().toISOString()
    lastCloudUpdatedAtRef.current = ts
    const res = await upsertCloudStateRow(client, cloudSync.userId, stateRef.current, ts)
    if (res.error) {
      setCloudSync((prev) => ({ ...prev, status: 'error', error: res.error ?? null }))
    } else {
      lastPushedSnapshotRef.current = serializeSyncContent(stateRef.current)
      setCloudSync((prev) => ({
        ...prev,
        status: 'synced',
        lastSyncedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        error: null,
      }))
    }
  }

  return (
    <JarvisContext.Provider
      value={{
        state,
        setActiveSection,
        updateSettings,
        toggleWidgetVisibility,
        setWidgetSize,
        moveWidget,
        resetWidgetLayout,
        addDashboardWidget,
        removeDashboardWidget,
        updateAccountBalance,
        addAccount,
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
        toggleBillMonthPaid,
        deleteBill,
        updateMonthlySpending,
        updateNetWorthExtras,
        saveSavingsGoal,
        deleteSavingsGoal,
        togglePriority,
        addPriority,
        updatePriority,
        deletePriority,
        markResponsibilityReviewed,
        addResponsibility,
        deleteResponsibility,
        addNote,
        updateNote,
        deleteNote,
        addProject,
        updateProject,
        updateProjectProgress,
        deleteProject,
        addProjectTask,
        updateProjectTask,
        moveProjectTask,
        deleteProjectTask,
        addProjectMilestone,
        toggleProjectMilestone,
        dismissProjectMilestone,
        deleteProjectMilestone,
        addProjectNote,
        updateProjectNote,
        deleteProjectNote,
        addProjectLink,
        deleteProjectLink,
        addEquipment,
        removeEquipment,
        updateFitnessProfile,
        addWeightLog,
        deleteWeightLog,
        addWorkout,
        updateWorkout,
        setWorkoutsSplit,
        deleteWorkout,
        addWorkoutLog,
        deleteWorkoutLog,
        updateNutritionTargets,
        addMeal,
        updateMeal,
        deleteMeal,
        updatePillarScore,
        addAiMemory,
        deleteAiMemory,
        clearAiMemories,
        importBackupJson,
        resetAllData,
        cloudSync,
        saveCloudConfig,
        clearCloudConfig,
        signInCloud,
        signUpCloud,
        signOutCloud,
        syncNow,
      }}
    >
      {children}
    </JarvisContext.Provider>
  )
}
