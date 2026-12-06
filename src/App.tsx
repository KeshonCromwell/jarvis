import { useEffect, useState } from 'react'
import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'
import AssistantPage from './pages/AssistantPage'
import FitnessPage from './pages/FitnessPage'
import HomeDashboard from './pages/HomeDashboard'
import NutritionPage from './pages/NutritionPage'
import ProjectsPage from './pages/ProjectsPage'
import SettingsPage from './pages/SettingsPage'
import TasksPage from './pages/TasksPage'
import {
  CalendarPage,
  FinancesPage,
  NotesPage,
} from './pages/WorkspacePages'
import { JarvisProvider } from './store/JarvisContext'
import { useJarvis } from './store/useJarvis'
import './styles/app.css'

function JarvisShell() {
  const { state } = useJarvis()
  const [isCustomizing, setIsCustomizing] = useState(false)

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches
    const availW = window.screen?.availWidth ?? 0
    const availH = window.screen?.availHeight ?? 0
    if (!isStandalone || availW < 1024 || availH < 640) return

    // If Chrome/Edge opened the standalone desktop app narrow or vertical, set a clean wide non-fullscreen window
    const isNarrowOrVertical =
      window.innerWidth < 1100 || window.innerHeight > window.innerWidth * 0.92
    if (!isNarrowOrVertical) return

    try {
      const targetW = Math.min(1320, Math.max(1140, Math.round(availW * 0.82)))
      const targetH = Math.min(840, Math.max(680, Math.round(availH * 0.84)))
      const left = Math.max(0, Math.round((availW - targetW) / 2))
      const top = Math.max(0, Math.round((availH - targetH) / 2))
      window.resizeTo(targetW, targetH)
      window.moveTo(left, top)
    } catch {
      // Ignore if host browser restricts window resizing
    }
  }, [])

  function renderActiveSection() {
    switch (state.activeSection) {
      case 'home':
        return (
          <HomeDashboard
            isCustomizing={isCustomizing}
            onCloseCustomize={() => setIsCustomizing(false)}
          />
        )
      case 'finances':
        return <FinancesPage />
      case 'calendar':
        return <CalendarPage />
      case 'projects':
        return <ProjectsPage />
      case 'notes':
        return <NotesPage />
      case 'tasks':
        return <TasksPage />
      case 'fitness':
        return <FitnessPage />
      case 'nutrition':
        return <NutritionPage />
      case 'assistant':
        return <AssistantPage />
      case 'settings':
        return <SettingsPage />
    }
  }

  return (
    <div className="os-shell">
      <Sidebar />

      <div className="os-workspace">
        <Topbar
          isCustomizing={isCustomizing}
          onToggleCustomize={() => setIsCustomizing((prev) => !prev)}
        />

        <main className="os-content">{renderActiveSection()}</main>

        <footer className="os-footer">
          <span>J.A.R.V.I.S.</span>
          <span>LOCAL-FIRST · CLOUD SYNC READY</span>
        </footer>
      </div>
    </div>
  )
}

export function App() {
  return (
    <JarvisProvider>
      <JarvisShell />
    </JarvisProvider>
  )
}

export default App
