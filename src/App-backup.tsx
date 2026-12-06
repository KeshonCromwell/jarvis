
import './App.css'

const sections = [
  {
    title: 'AI Assistant',
    description: 'Your central intelligence and personal assistant.',
    icon: '◈',
    color: 'blue',
  },
  {
    title: 'Performance',
    description: 'Coaching, accountability, goals and progress.',
    icon: '◎',
    color: 'purple',
  },
  {
    title: 'Business Center',
    description: 'Projects, ventures, income and execution.',
    icon: '⌘',
    color: 'green',
  },
  {
    title: 'Life Management',
    description: 'Schedule, tasks, bills and daily routines.',
    icon: '◷',
    color: 'orange',
  },
  {
    title: 'Workout & Nutrition',
    description: 'Training, meal planning and physical progress.',
    icon: '✳',
    color: 'red',
  },
]

function App() {
  return (
    <main className="jarvis">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-icon">J</span>
          <div>
            <h2>JARVIS</h2>
            <span>PERSONAL SYSTEM</span>
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>

        <nav>
          {sections.map((section, index) => (
            <button
              className={`nav-item ${index === 0 ? 'active' : ''}`}
              key={section.title}
            >
              <span>{section.icon}</span>
              {section.title}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <span className="status-dot" />
          SYSTEM ONLINE
        </div>
      </aside>

      <section className="main-content">
        <header className="topbar">
          <div>
            <span className="eyebrow">PERSONAL OPERATING SYSTEM</span>
            <h1>Good to see you.</h1>
          </div>
          <div className="system-status">● ALL SYSTEMS READY</div>
        </header>

        <section className="welcome-panel">
          <div>
            <span className="eyebrow">YOUR PERSONAL COMMAND CENTER</span>
            <h2>What are we working on today?</h2>
            <p>
              Your goals, projects, health and daily life — organized in one place.
            </p>
          </div>
          <div className="welcome-symbol">J</div>
        </section>

        <div className="section-heading">
          <div>
            <span className="eyebrow">YOUR WORKSPACE</span>
            <h2>Systems & Modules</h2>
          </div>
          <span className="module-count">05 MODULES</span>
        </div>

        <div className="module-grid">
          {sections.map((section) => (
            <button
              className={`module-card ${section.color}`}
              key={section.title}
            >
              <span className="module-icon">{section.icon}</span>
              <h3>{section.title}</h3>
              <p>{section.description}</p>
              <span className="module-open">OPEN MODULE ↗</span>
            </button>
          ))}
        </div>

        <footer>
          JARVIS PERSONAL SYSTEM <span>•</span> DEVELOPMENT BUILD 01
        </footer>
      </section>
    </main>
  )
}

export default App
