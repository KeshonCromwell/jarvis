import { useState } from 'react'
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
          <span>JARVIS PERSONAL OPERATING SYSTEM · PHASE 01</span>
          <span>LOCAL-FIRST STORAGE · TAURI DESKTOP COMPATIBLE</span>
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
