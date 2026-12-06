import { ArrowUpRight } from 'lucide-react'
import { useJarvis } from '../../store/useJarvis'
import { computeJarvisTelemetry } from '../../utils/jarvisTelemetry'

export default function ProgressionSystemWidget() {
  const { state, setActiveSection } = useJarvis()
  const telemetry = computeJarvisTelemetry(state)
  const pillars = telemetry.pillars
  const avgScore = telemetry.overallScore

  const history =
    avgScore === 0
      ? [
          { label: 'Start', index: 0 },
          { label: 'Today', index: 0 },
        ]
      : [
          { label: 'Start', index: 0 },
          { label: 'Setup', index: Math.round(avgScore * 0.45) },
          { label: 'Momentum', index: Math.round(avgScore * 0.78) },
          { label: 'Today', index: avgScore },
        ]

  const width = 560
  const height = 108
  const padX = 16
  const padY = 18
  const minVal = 0
  const maxVal = 100

  const points = history.map((pt, idx) => {
    const x = padX + (idx / Math.max(1, history.length - 1)) * (width - padX * 2)
    const norm = (pt.index - minVal) / (maxVal - minVal)
    const y = height - padY - norm * (height - padY * 2)
    return { x, y, label: pt.label, value: pt.index }
  })

  const pathD = points
    .map((p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y}`
      const prev = points[idx - 1]
      const cx = (prev.x + p.x) / 2
      return `C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`
    })
    .join(' ')

  const areaD = `${pathD} L ${points[points.length - 1].x} ${height} L ${points[0].x} ${height} Z`
  const lastPoint = points[points.length - 1]

  return (
    <article className="os-panel">
      <div className="os-panel-header">
        <div>
          <h2 className="os-panel-title">Progression</h2>
          <p className="os-panel-subtitle">
            Real-world consistency across five life pillars
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="badge-delta accent tabular">{avgScore} / 100</span>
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

      <div className="progression-chart-box">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '6px',
            fontSize: '11.5px',
          }}
        >
          <span style={{ color: 'var(--text-secondary)' }}>
            {avgScore === 0 ? 'Baseline initialized · builds with consistency' : 'Consistency trajectory'}
          </span>
          <span
            style={{
              padding: '2px 9px',
              borderRadius: '999px',
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              color: '#ffffff',
              fontFamily: 'var(--font-mono)',
              fontSize: '10.5px',
            }}
          >
            {avgScore} IDX
          </span>
        </div>

        <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="102">
          <defs>
            <linearGradient id="progAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f4f4f5" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#f4f4f5" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[28, 56, 84].map((y) => (
            <line
              key={y}
              x1="0"
              y1={y}
              x2={width}
              y2={y}
              stroke="rgba(255, 255, 255, 0.045)"
              strokeDasharray="3 4"
            />
          ))}

          <path d={areaD} fill="url(#progAreaGrad)" />
          <path d={pathD} fill="none" stroke="#e4e4e7" strokeWidth="1.8" />

          <line
            x1={lastPoint.x}
            y1={lastPoint.y}
            x2={lastPoint.x}
            y2={height}
            stroke="rgba(255, 255, 255, 0.35)"
            strokeWidth="1.2"
          />
          <circle
            cx={lastPoint.x}
            cy={lastPoint.y}
            r="4"
            fill="#ffffff"
            stroke="#a1a1aa"
            strokeWidth="2"
          />
        </svg>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '2px 8px 0',
            fontFamily: 'var(--font-mono)',
            fontSize: '10px',
            color: 'var(--text-muted)',
          }}
        >
          {history.map((h) => (
            <span key={h.label}>{h.label}</span>
          ))}
        </div>
      </div>

      <div className="progression-pillars-grid">
        {pillars.map((pillar) => (
          <div key={pillar.id} className="pillar-card">
            <div className="pillar-top">
              <span className="pillar-score tabular">{pillar.score}</span>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  color: 'var(--text-muted)',
                }}
              >
                / 100
              </span>
            </div>
            <div className="pillar-bar">
              <div className="pillar-bar-fill" style={{ width: `${pillar.score}%` }} />
            </div>
            <div className="pillar-name">{pillar.label}</div>
            <div className="pillar-sub">
              {pillar.streakOrCountLabel}
            </div>
          </div>
        ))}
      </div>
    </article>
  )
}
