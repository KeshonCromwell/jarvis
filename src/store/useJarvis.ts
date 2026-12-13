import { createContext, useContext } from 'react'
import type {
  AccountTransaction,
  AiMemoryEntry,
  BankAccount,
  BillItem,
  CloudSyncInfo,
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

export interface JarvisContextValue {
  state: JarvisState
  setActiveSection: (section: NavSectionId) => void
  updateSettings: (patch: Partial<JarvisSettings>) => void
  toggleWidgetVisibility: (id: WidgetId) => void
  setWidgetSize: (id: WidgetId, size: WidgetSize) => void
  moveWidget: (id: WidgetId, direction: 'up' | 'down') => void
  resetWidgetLayout: () => void
  addDashboardWidget: (id: WidgetId) => void
  removeDashboardWidget: (id: WidgetId) => void
  updateAccountBalance: (accountId: string, balance: number, accountLastFour?: string) => void
  addAccount: (account: Omit<BankAccount, 'id' | 'lastUpdated'>) => void
  deleteAccount: (accountId: string) => void
  addTransaction: (
    tx: Omit<AccountTransaction, 'id' | 'appliedToBalance'>,
    updateAccountBalance: boolean
  ) => void
  updateTransaction: (
    txId: string,
    patch: Partial<Omit<AccountTransaction, 'id' | 'accountId' | 'appliedToBalance'>>
  ) => void
  deleteTransaction: (txId: string) => void
  addBill: (bill: Omit<BillItem, 'id' | 'paidThisCycle'>) => void
  upsertBillFromEmail: (data: {
    billName: string
    category: string
    sender?: string
    amount: number | null
    pastDueAmount: number | null
    minimumDue: number | null
    dueDate: string | null
    preferredBillId?: string
  }) => void
  updateBill: (billId: string, patch: Partial<Omit<BillItem, 'id'>>) => void
  setBillAmountForMonth: (billId: string, monthKey: string, amount: number) => void
  logBillPayment: (billId: string, paymentAmount: number, monthKey?: string) => void
  toggleBillPaid: (billId: string) => void
  toggleBillMonthPaid: (billId: string, monthKey: string) => void
  deleteBill: (billId: string) => void
  updateMonthlySpending: (spending: number, budget?: number) => void
  updateNetWorthExtras: (assets: number, liabilities: number) => void
  saveSavingsGoal: (goal: Omit<SavingsGoal, 'id' | 'status'> & { id?: string }) => void
  deleteSavingsGoal: (goalId: string) => void
  togglePriority: (priorityId: string) => void
  addPriority: (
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
  ) => void
  updatePriority: (
    priorityId: string,
    patch: Partial<Omit<PriorityItem, 'id'>>
  ) => void
  deletePriority: (priorityId: string) => void
  markResponsibilityReviewed: (id: string) => void
  addResponsibility: (item: Omit<ResponsibilityItem, 'id'>) => void
  deleteResponsibility: (id: string) => void
  addNote: (note: Omit<NoteEntry, 'id' | 'updatedAt'>) => string
  updateNote: (
    id: string,
    patch: Partial<Omit<NoteEntry, 'id' | 'updatedAt'>>
  ) => void
  deleteNote: (id: string) => void
  addProject: (
    project: Omit<
      ProjectWorkspace,
      'id' | 'boardTasks' | 'milestones' | 'projectNotes' | 'links'
    >
  ) => string
  updateProject: (id: string, patch: Partial<Omit<ProjectWorkspace, 'id'>>) => void
  updateProjectProgress: (id: string, progress: number) => void
  deleteProject: (id: string) => void
  addProjectTask: (projectId: string, title: string, column: ProjectTaskColumn) => void
  updateProjectTask: (
    projectId: string,
    taskId: string,
    patch: Partial<Omit<ProjectTask, 'id'>>
  ) => void
  moveProjectTask: (projectId: string, taskId: string, column: ProjectTaskColumn) => void
  deleteProjectTask: (projectId: string, taskId: string) => void
  addProjectMilestone: (projectId: string, title: string, targetDate?: string) => void
  toggleProjectMilestone: (projectId: string, milestoneId: string) => void
  dismissProjectMilestone: (projectId: string, milestoneId: string) => void
  deleteProjectMilestone: (projectId: string, milestoneId: string) => void
  addProjectNote: (projectId: string, title: string, content: string) => string
  updateProjectNote: (
    projectId: string,
    noteId: string,
    patch: { title?: string; content?: string }
  ) => void
  deleteProjectNote: (projectId: string, noteId: string) => void
  addProjectLink: (projectId: string, label: string, url: string) => void
  deleteProjectLink: (projectId: string, linkId: string) => void
  addEquipment: (label: string) => void
  removeEquipment: (label: string) => void
  updateFitnessProfile: (patch: Partial<FitnessProfile>) => void
  addWeightLog: (weightLbs: number, dateIso?: string) => void
  deleteWeightLog: (id: string) => void
  addWorkout: (workout: Omit<WorkoutEntry, 'id'>) => void
  updateWorkout: (id: string, patch: Partial<Omit<WorkoutEntry, 'id'>>) => void
  setWorkoutsSplit: (workouts: Omit<WorkoutEntry, 'id'>[]) => void
  deleteWorkout: (id: string) => void
  addWorkoutLog: (log: Omit<WorkoutLog, 'id'>) => void
  deleteWorkoutLog: (id: string) => void
  updateNutritionTargets: (targets: NutritionTargets) => void
  addMeal: (meal: Omit<MealEntry, 'id'>) => string
  updateMeal: (id: string, patch: Partial<Omit<MealEntry, 'id'>>) => void
  deleteMeal: (id: string) => void
  updatePillarScore: (pillarId: string, score: number, consistencyDays?: number) => void
  addAiMemory: (fact: string, category?: AiMemoryEntry['category'], source?: string) => void
  deleteAiMemory: (id: string) => void
  clearAiMemories: () => void
  importBackupJson: (rawJson: string) => { ok: boolean; error?: string }
  resetAllData: () => void
  cloudSync: CloudSyncInfo
  saveCloudConfig: (url: string, anonKey: string) => boolean
  clearCloudConfig: () => void
  signInCloud: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  signUpCloud: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; needsConfirmation?: boolean; error?: string }>
  signOutCloud: () => Promise<void>
  syncNow: () => Promise<void>
}

export const JarvisContext = createContext<JarvisContextValue | null>(null)

export function useJarvis(): JarvisContextValue {
  const ctx = useContext(JarvisContext)
  if (!ctx) {
    throw new Error('useJarvis must be used within a JarvisProvider')
  }
  return ctx
}
