export type NavSectionId =
  | 'home'
  | 'finances'
  | 'calendar'
  | 'projects'
  | 'notes'
  | 'tasks'
  | 'fitness'
  | 'nutrition'
  | 'assistant'
  | 'settings'

export interface NavItemConfig {
  id: NavSectionId
  label: string
  shortLabel: string
  subtitle: string
  group: 'core' | 'life' | 'system'
}

export interface BankAccount {
  id: string
  name: string
  type: 'checking' | 'savings' | 'reserve' | 'investment'
  accountLastFour?: string
  balance: number
  lastUpdated: string
}

export interface AccountTransaction {
  id: string
  accountId: string
  direction: 'out' | 'in'
  description: string
  amount: number
  category: string
  date: string
  note?: string
  appliedToBalance?: boolean
}

export interface BillItem {
  id: string
  name: string
  category: string
  amount: number
  pastDueAmount?: number
  minimumDue?: number
  dueDate: string
  frequency: 'Monthly' | 'Weekly' | 'Yearly' | 'One-Time'
  isRecurring?: boolean
  isVariableAmount?: boolean
  monthlyAmounts?: Record<string, number>
  paidAmounts?: Record<string, number>
  emailSenderFilter?: string
  autopay: boolean
  paidThisCycle: boolean
  paidMonths?: Record<string, boolean>
}

export interface SavingsGoal {
  id: string
  name: string
  category: string
  currentAmount: number
  targetAmount: number
  targetDate: string
  status: 'active' | 'completed'
}

export interface PriorityItem {
  id: string
  title: string
  domain: 'Finance' | 'Career' | 'Health' | 'Project' | 'Personal'
  completed: boolean
  isMajor: boolean
  scope: 'daily' | 'weekly' | 'quarterly'
  dateIso?: string
  weekStartIso?: string
  quarterKey?: string
  linkedQuarterId?: string
  linkedWeekId?: string
  dueLabel?: string
}

export interface ResponsibilityItem {
  id: string
  title: string
  type: 'bill' | 'deadline' | 'event' | 'appointment'
  dateLabel: string
  isoDate?: string
  timeOrAmount: string
  isMajor?: boolean
  status: 'upcoming' | 'due-soon' | 'reviewed'
  linkedSystem: string
}

export interface ProgressionPillar {
  id: string
  label: string
  score: number
  consistencyDays: number
}

export interface ProgressionSnapshot {
  label: string
  index: number
}

export interface NoteEntry {
  id: string
  title: string
  body: string
  richHtml?: string
  tags?: string[]
  pinned?: boolean
  category: 'Quick Note' | 'Idea' | 'Research' | 'Saved Link'
  updatedAt: string
}

export type ProjectTaskColumn = 'ideas' | 'todo' | 'in_progress' | 'done'

export interface ProjectTask {
  id: string
  title: string
  notes?: string
  column: ProjectTaskColumn
  radarDismissed?: boolean
}

export interface ProjectMilestone {
  id: string
  title: string
  targetDate?: string
  completed: boolean
  radarDismissed?: boolean
}

export interface ProjectNote {
  id: string
  title: string
  content: string
  updatedAt: string
}

export interface ProjectLink {
  id: string
  label: string
  url: string
}

export interface ProjectWorkspace {
  id: string
  name: string
  domain: string
  description?: string
  status: 'Active' | 'Planning' | 'Paused' | 'Completed'
  progress: number
  nextMilestone: string
  boardTasks: ProjectTask[]
  milestones: ProjectMilestone[]
  projectNotes: ProjectNote[]
  links: ProjectLink[]
}

export type FitnessGoal = 'build-muscle' | 'lose-fat' | 'recomp' | 'endurance'

export type FitnessStage = 'beginner' | 'intermediate' | 'advanced'

export interface FitnessProfile {
  goal: FitnessGoal
  experience: FitnessStage
  splitPreset?: string
  planStartIso?: string
  bodyweightLbs?: number
  targetBodyweightLbs?: number
  heightLabel?: string
  weekNumber?: number
  trainingDaysPerWeek: 3 | 4 | 5
  weeklyGroceryBudget?: number
}

export interface WeightLog {
  id: string
  dateIso: string
  weightLbs: number
}

export interface WorkoutExercise {
  id: string
  name: string
  sets: number
  reps: string
  weightLbs?: number
  maxWeightLbs?: number
  muscleGroup?: string
  completedWeekStartIso?: string
  equipmentTag?: string
  cue?: string
}

export interface WorkoutEntry {
  id: string
  day: string
  weekday?: string
  focus: string
  isRestDay?: boolean
  muscleTargets?: string[]
  volumeHint?: string
  notes?: string
  exercises?: WorkoutExercise[]
  lastCompletedIso?: string
}

export interface WorkoutLog {
  id: string
  dateIso: string
  workoutId?: string
  workoutLabel: string
  exercisesDone: {
    name: string
    sets: number
    reps: string
    weightLbs?: number
  }[]
  rpe: 'easy' | 'solid' | 'hard'
  notes?: string
}

export type MealSlot = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack' | 'Meal Prep' | 'Drinks'

export interface MealEntry {
  id: string
  name: string
  calories: number
  protein: number
  carbs: number
  fats: number
  slot?: MealSlot
  isPlanTemplate?: boolean
  dateIso?: string
  estCost?: number
  ingredients?: string
  recipeNotes?: string
  servings?: number
  prepTime?: string
  isMealPrep?: boolean
  updatedAt?: string
}

export interface NutritionTargets {
  calories: number
  protein: number
  carbs: number
  fats: number
}

export type WidgetId =
  | 'top-priorities'
  | 'savings-goals'
  | 'financial-overview'
  | 'upcoming-responsibilities'
  | 'fitness-weekly'
  | 'projects-pulse'
  | 'nutrition-recipes'
  | 'notes-quick'
  | 'ai-command'
  | 'execution-brief'

export interface DashboardWidgetCatalogItem {
  id: WidgetId
  title: string
  description: string
  category: string
  defaultSize: WidgetSize
}

export type WidgetSize = 'compact' | 'standard' | 'wide' | 'full'

export interface DashboardWidgetConfig {
  id: WidgetId
  title: string
  visible: boolean
  size: WidgetSize
  order: number
}

export interface AiMemoryEntry {
  id: string
  fact: string
  category: 'preference' | 'fact' | 'research' | 'routine'
  learnedAt: string
  source?: string
}

export interface JarvisSettings {
  operatorName: string
  phoneticOperatorName?: string
  operatorAvatar?: string
  homeAddress?: string
  billWatchSenders?: string
  billAutoApply?: boolean
  systemTitle: string
  sidebarCollapsed: boolean
  showNetWorth: boolean
  ambientGlowIntensity: 'subtle' | 'balanced'
  voiceProvider?: 'browser' | 'elevenlabs' | 'openai-tts' | 'local-tts'
  elevenLabsApiKey?: string
  elevenLabsVoiceId?: string
  openaiTtsVoice?: string
  localTtsEndpoint?: string
  llmProvider?: 'auto' | 'local-rules' | 'gemini' | 'groq' | 'openrouter' | 'ollama' | 'openai'
  ollamaUrl?: string
  ollamaModel?: string
  openaiApiKey?: string
  openaiModel?: string
  geminiApiKey?: string
  geminiModel?: string
  groqApiKey?: string
  groqModel?: string
  openrouterApiKey?: string
  openrouterModel?: string
}

export interface CloudSyncInfo {
  configured: boolean
  fromEnv: boolean
  userId: string | null
  userEmail: string | null
  status: 'local-only' | 'connecting' | 'synced' | 'syncing' | 'error'
  lastSyncedAt: string | null
  error: string | null
}

export interface JarvisState {
  version: number
  activeSection: NavSectionId
  settings: JarvisSettings
  widgets: DashboardWidgetConfig[]
  accounts: BankAccount[]
  transactions: AccountTransaction[]
  bills: BillItem[]
  monthlySpending: number
  monthlyBudget: number
  estimatedAssetsValue: number
  estimatedLiabilities: number
  savingsGoals: SavingsGoal[]
  priorities: PriorityItem[]
  responsibilities: ResponsibilityItem[]
  progressionPillars: ProgressionPillar[]
  progressionHistory: ProgressionSnapshot[]
  notes: NoteEntry[]
  projects: ProjectWorkspace[]
  equipment: string[]
  fitnessProfile: FitnessProfile
  weightLogs: WeightLog[]
  workouts: WorkoutEntry[]
  workoutLogs: WorkoutLog[]
  nutritionTargets: NutritionTargets
  meals: MealEntry[]
  aiMemories?: AiMemoryEntry[]
}
