import { useState } from 'react'
import { Sparkles, Sprout } from 'lucide-react'
import { useJarvis } from '../../store/useJarvis'
import { computeJarvisTelemetry } from '../../utils/jarvisTelemetry'

export default function LivingTreeWidget() {
  const { state, setActiveSection } = useJarvis()
  const [previewGrowth, setPreviewGrowth] = useState(false)

  const dailyTasks = state.priorities.filter((p) => p.scope === 'daily')
  const completedDaily = dailyTasks.filter((p) => p.completed).length
  const dailyRatio = dailyTasks.length > 0 ? completedDaily / dailyTasks.length : 0

  const telemetry = computeJarvisTelemetry(state)
  const liveVitality = Math.round(telemetry.overallScore * 0.65 + dailyRatio * 100 * 0.35)
  const displayedVitality = previewGrowth ? 82 : liveVitality

  const isSeeded = displayedVitality === 0
  const canopyColor = isSeeded ? '#71717a' : '#e4e4e7'
  const leafAccent = isSeeded ? '#52525b' : '#a1a1aa'

  const stageLabel = isSeeded
    ? 'Stage I · Seeded'
    : displayedVitality >= 75
    ? 'Stage IV · Flourishing'
    : displayedVitality >= 40
    ? 'Stage III · Growing'
    : 'Stage II · Sprouting'

  const canopyNodes = isSeeded
    ? [
        { cx: 140, cy: 118, r: 12 },
        { cx: 126, cy: 128, r: 10 },
        { cx: 154, cy: 128, r: 10 },
      ]
    : [
        { cx: 140, cy: 52, r: 22 },
        { cx: 108, cy: 70, r: 19 },
        { cx: 172, cy: 68, r: 19 },
        { cx: 88, cy: 95, r: 16 },
        { cx: 192, cy: 94, r: 16 },
        { cx: 125, cy: 84, r: 20 },
        { cx: 158, cy: 86, r: 20 },
      ]

  const activeFireflies = isSeeded
    ? []
    : [
        { cx: 92, cy: 54 },
        { cx: 186, cy: 48 },
        { cx: 74, cy: 112 },
        { cx: 206, cy: 108 },
        { cx: 140, cy: 28 },
      ]

  return (
    <article className="os-panel">
      <div className="os-panel-header">
        <div>
          <h2 className="os-panel-title">Living Tree</h2>
          <p className="os-panel-subtitle">Reflects daily consistency & growth</p>
        </div>

        <button
          type="button"
          className="mini-ctrl-btn"
          onClick={() => setPreviewGrowth((v) => !v)}
          title="Preview flourishing canopy state"
        >
          <Sprout size={12} />
          {previewGrowth ? 'Current State' : 'Preview Growth'}
        </button>
      </div>

      <div className="living-tree-stage">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '11px',
          }}
        >
          <span className={`badge-delta ${isSeeded ? 'accent' : 'positive'}`}>
            <Sparkles size={10} />
            {stageLabel}
          </span>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '10.5px',
              color: 'var(--text-muted)',
            }}
          >
            {dailyTasks.length > 0
              ? `${completedDaily}/${dailyTasks.length} daily done`
              : 'Ready to grow'}
          </span>
        </div>

        <div className="tree-svg-wrap">
          <svg
            viewBox="0 0 280 210"
            width="100%"
            height="190"
            role="img"
            aria-label={`Digital living tree at ${displayedVitality}% vitality`}
          >
            <defs>
              <radialGradient id="canopyAura" cx="50%" cy="50%" r="50%">
                <stop
                  offset="0%"
                  stopColor={canopyColor}
                  stopOpacity={isSeeded ? 0.14 : 0.34}
                />
                <stop offset="100%" stopColor={canopyColor} stopOpacity="0" />
              </radialGradient>
              <linearGradient id="trunkGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8d8ea8" />
                <stop offset="100%" stopColor="#35374a" />
              </linearGradient>
            </defs>

            <ellipse
              cx="140"
              cy="184"
              rx="86"
              ry="14"
              fill="none"
              stroke="rgba(164, 162, 255, 0.22)"
              strokeWidth="1"
            />
            <ellipse
              cx="140"
              cy="184"
              rx="52"
              ry="7"
              fill={isSeeded ? 'rgba(127,123,255,0.1)' : 'rgba(127,123,255,0.2)'}
            />

            <circle cx="140" cy={isSeeded ? 128 : 78} r={isSeeded ? 46 : 76} fill="url(#canopyAura)" />

            {isSeeded ? (
              <>
                <path
                  d="M140,183 L140,126"
                  fill="none"
                  stroke="url(#trunkGrad)"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <path
                  d="M140,152 C132,142 126,136 122,130 M140,148 C148,138 154,134 158,130"
                  fill="none"
                  stroke="rgba(145, 146, 175, 0.55)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                <path
                  d="M134,183 C135,152 135,134 132,114 C128,98 113,86 96,76"
                  fill="none"
                  stroke="url(#trunkGrad)"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                />
                <path
                  d="M146,183 C145,152 145,134 148,114 C152,96 168,85 184,74"
                  fill="none"
                  stroke="url(#trunkGrad)"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <path
                  d="M140,182 L140,94 C140,78 140,66 140,56"
                  fill="none"
                  stroke="url(#trunkGrad)"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                />
                <path
                  d="M136,128 C122,118 106,108 92,98 M144,124 C158,114 174,104 188,96"
                  fill="none"
                  stroke="rgba(145, 146, 175, 0.55)"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
              </>
            )}

            <g className="tree-canopy-pulse">
              {canopyNodes.map((node, idx) => (
                <circle
                  key={idx}
                  cx={node.cx}
                  cy={node.cy}
                  r={node.r}
                  fill={idx % 2 === 0 ? canopyColor : leafAccent}
                  fillOpacity={isSeeded ? 0.16 : 0.22}
                  stroke={idx % 2 === 0 ? canopyColor : leafAccent}
                  strokeOpacity={isSeeded ? 0.35 : 0.48}
                  strokeWidth="1"
                />
              ))}
            </g>

            {activeFireflies.map((pt, idx) => (
              <circle key={idx} cx={pt.cx} cy={pt.cy} r="2.2" fill="#c7d2fe" opacity="0.85" />
            ))}
          </svg>
        </div>

        <div className="tree-telemetry-bar">
          <div className="tree-stat">
            <span>Vitality</span>
            <strong className="tabular">{displayedVitality}%</strong>
          </div>
          <div className="tree-stat">
            <span>Status</span>
            <strong>{isSeeded ? 'Awaiting Input' : 'Growing'}</strong>
          </div>
          <div className="tree-stat" style={{ textAlign: 'right' }}>
            <span>System</span>
            <button
              type="button"
              onClick={() => setActiveSection('tasks')}
              style={{
                background: 'none',
                border: 0,
                padding: 0,
                textAlign: 'right',
                fontSize: '12px',
                color: 'var(--accent-bright)',
              }}
            >
              Tasks ↗
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}
