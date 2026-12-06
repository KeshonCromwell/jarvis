import { useRef, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  Cpu,
  Database,
  Download,
  HardDrive,
  RotateCcw,
  Sliders,
  Upload,
  Volume2,
} from 'lucide-react'
import { useJarvis } from '../store/useJarvis'
import { estimateStorageBytes } from '../store/storage'
import { speakWithJarvisEngine } from '../utils/jarvisSpeech'
import type { SpeechHandle } from '../utils/jarvisSpeech'

export default function SettingsPage() {
  const {
    state,
    setActiveSection,
    updateSettings,
    toggleWidgetVisibility,
    resetWidgetLayout,
    importBackupJson,
    resetAllData,
  } = useJarvis()
  const [confirmReset, setConfirmReset] = useState(false)
  const [backupStatus, setBackupStatus] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const testHandleRef = useRef<SpeechHandle | null>(null)

  const storageKb = (estimateStorageBytes() / 1024).toFixed(2)
  const voiceProvider = state.settings.voiceProvider ?? 'browser'
  const llmProvider = state.settings.llmProvider ?? 'local-rules'
  const researchCount = state.notes.filter(
    (n) =>
      n.category === 'Research' ||
      (n.tags ?? []).some((t) => /research|study|book|workout|wealth/i.test(t))
  ).length

  function handleTestVoice() {
    testHandleRef.current?.stop()
    const op = state.settings.operatorName?.trim() || 'Keshon'
    testHandleRef.current = speakWithJarvisEngine({
      text: `At your service, ${op}. All local systems are online and calibrated.`,
      settings: state.settings,
      voiceEnabled: true,
    })
  }

  function handleExportBackup() {
    const json = JSON.stringify(state, null, 2)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const dateStamp = new Date().toISOString().slice(0, 10)
    a.href = url
    a.download = `jarvis-backup-${dateStamp}.json`
    a.click()
    URL.revokeObjectURL(url)
    setBackupStatus({ tone: 'ok', text: `Exported jarvis-backup-${dateStamp}.json` })
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const result = importBackupJson(String(reader.result ?? ''))
      if (result.ok) {
        setBackupStatus({ tone: 'ok', text: `Restored backup from ${file.name}` })
      } else {
        setBackupStatus({ tone: 'err', text: result.error ?? 'Backup restore failed' })
      }
    }
    reader.readAsText(file)
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <div className="page-header-eyebrow">SYSTEM PREFERENCES</div>
          <h1>Settings</h1>
          <p>
            Personalize your profile, dashboard behavior, and local-first storage.
          </p>
        </div>
      </div>

      <div className="workspace-grid-2">
        <article className="os-panel">
          <div className="os-panel-header">
            <div>
              <h2 className="os-panel-title">Profile & Interface</h2>
              <p className="os-panel-subtitle">Saved automatically on this device</p>
            </div>
            <span className="os-icon-tile">
              <Sliders size={16} />
            </span>
          </div>

          <div className="form-stack">
            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="operator-name-setting">Your Name</label>
                <input
                  id="operator-name-setting"
                  value={state.settings.operatorName}
                  placeholder="Keshon"
                  onChange={(e) => updateSettings({ operatorName: e.target.value })}
                />
              </div>

              <div className="field-group">
                <label htmlFor="phonetic-name-setting">Spoken Pronunciation</label>
                <input
                  id="phonetic-name-setting"
                  value={state.settings.phoneticOperatorName ?? ''}
                  placeholder="Keyshawn (auto for Keshon)"
                  onChange={(e) => updateSettings({ phoneticOperatorName: e.target.value })}
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="system-title-setting">Sidebar Subtitle</label>
              <input
                id="system-title-setting"
                value={state.settings.systemTitle}
                onChange={(e) => updateSettings({ systemTitle: e.target.value })}
              />
            </div>

            <div
              className="os-subcard"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <div>
                <div style={{ fontSize: '13px', fontWeight: 500 }}>Net Worth Display</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  Show Net Worth tab inside Financial Overview
                </div>
              </div>
              <button
                type="button"
                className={`os-btn ${state.settings.showNetWorth ? 'os-btn-primary' : ''}`}
                onClick={() => updateSettings({ showNetWorth: !state.settings.showNetWorth })}
              >
                {state.settings.showNetWorth ? 'Enabled' : 'Hidden'}
              </button>
            </div>

            <div className="os-subcard">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Volume2 size={15} style={{ color: 'var(--accent-bright)' }} />
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 500 }}>J.A.R.V.I.S. Voice Engine</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      Connect a cloned Paul Bettany voice via ElevenLabs or local XTTS-v2/Piper
                    </div>
                  </div>
                </div>
                <button type="button" className="os-btn" onClick={handleTestVoice}>
                  Test Voice
                </button>
              </div>

              <div className="pill-tabs" style={{ marginBottom: '10px' }}>
                {(
                  [
                    { id: 'browser', label: 'Browser Built-In' },
                    { id: 'elevenlabs', label: 'ElevenLabs Clone' },
                    { id: 'local-tts', label: 'Local XTTS / Piper' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    className={`pill-tab ${voiceProvider === mode.id ? 'active' : ''}`}
                    onClick={() => updateSettings({ voiceProvider: mode.id })}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {voiceProvider === 'browser' && (
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  Browser synthesis uses installed OS voices (does not include actor voice clones). Choose <strong>ElevenLabs Clone</strong> or a local <strong>XTTS-v2 / Piper</strong> server to speak in a true Paul Bettany JARVIS clone. &ldquo;Keshon&rdquo; is always pronounced &ldquo;Keyshawn&rdquo;.
                </div>
              )}

              {voiceProvider === 'elevenlabs' && (
                <div className="field-row-2">
                  <div className="field-group">
                    <label htmlFor="el-voice-id">ElevenLabs Voice ID</label>
                    <input
                      id="el-voice-id"
                      value={state.settings.elevenLabsVoiceId ?? ''}
                      placeholder="Paste custom JARVIS Voice ID"
                      onChange={(e) => updateSettings({ elevenLabsVoiceId: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="el-api-key">ElevenLabs API Key</label>
                    <input
                      id="el-api-key"
                      type="password"
                      value={state.settings.elevenLabsApiKey ?? ''}
                      placeholder="xi-api-key (stored locally)"
                      onChange={(e) => updateSettings({ elevenLabsApiKey: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {voiceProvider === 'local-tts' && (
                <div className="field-group">
                  <label htmlFor="local-tts-url">Local Neural TTS Endpoint (POST JSON {`{ text }`})</label>
                  <input
                    id="local-tts-url"
                    value={state.settings.localTtsEndpoint ?? 'http://localhost:5050/speak'}
                    placeholder="http://localhost:5050/speak"
                    onChange={(e) => updateSettings({ localTtsEndpoint: e.target.value })}
                  />
                </div>
              )}
            </div>

            <div className="os-subcard">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Cpu size={15} style={{ color: 'var(--accent-bright)' }} />
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 500 }}>J.A.R.V.I.S. Reasoning &amp; Research Brain</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      Executes OS commands now · connect local Ollama (free) or OpenAI for deep reasoning
                    </div>
                  </div>
                </div>
              </div>

              <div className="pill-tabs" style={{ marginBottom: '10px' }}>
                {(
                  [
                    { id: 'local-rules', label: 'Local Commands' },
                    { id: 'ollama', label: 'Ollama (Free Local AI)' },
                    { id: 'openai', label: 'OpenAI API' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    className={`pill-tab ${llmProvider === mode.id ? 'active' : ''}`}
                    onClick={() => updateSettings({ llmProvider: mode.id })}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {llmProvider === 'local-rules' && (
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  Direct command execution is active offline (priorities, workouts, equipment, expenses, calendar, notes). Switch to <strong>Ollama</strong> (free local LLM on your PC) or <strong>OpenAI</strong> to synthesize full workouts from uploaded books and studies.
                </div>
              )}

              {llmProvider === 'ollama' && (
                <div className="field-row-2">
                  <div className="field-group">
                    <label htmlFor="ollama-url">Ollama Endpoint</label>
                    <input
                      id="ollama-url"
                      value={state.settings.ollamaUrl ?? 'http://localhost:11434'}
                      onChange={(e) => updateSettings({ ollamaUrl: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="ollama-model">Model Name</label>
                    <input
                      id="ollama-model"
                      value={state.settings.ollamaModel ?? 'llama3.2'}
                      placeholder="llama3.2"
                      onChange={(e) => updateSettings({ ollamaModel: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {llmProvider === 'openai' && (
                <div className="field-row-2">
                  <div className="field-group">
                    <label htmlFor="openai-model">Model</label>
                    <input
                      id="openai-model"
                      value={state.settings.openaiModel ?? 'gpt-4o-mini'}
                      placeholder="gpt-4o-mini"
                      onChange={(e) => updateSettings({ openaiModel: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="openai-key">OpenAI API Key</label>
                    <input
                      id="openai-key"
                      type="password"
                      value={state.settings.openaiApiKey ?? ''}
                      placeholder="sk-... (stored locally)"
                      onChange={(e) => updateSettings({ openaiApiKey: e.target.value })}
                    />
                  </div>
                </div>
              )}

              <div
                style={{
                  marginTop: '10px',
                  paddingTop: '10px',
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  <BookOpen size={14} />
                  <span>
                    <strong>{researchCount}</strong> research notes indexed for AI context
                  </span>
                </div>
                <button
                  type="button"
                  className="os-btn"
                  style={{ height: '29px', padding: '0 10px', fontSize: '11.5px' }}
                  onClick={() => setActiveSection('notes')}
                >
                  Open Research Vault
                  <ArrowUpRight size={12} />
                </button>
              </div>
            </div>

            <div
              className="os-subcard"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <div>
                <div style={{ fontSize: '13px', fontWeight: 500 }}>Ambient Horizon Lighting</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  Adjust glow intensity on featured dashboard panels
                </div>
              </div>
              <button
                type="button"
                className="os-btn"
                onClick={() =>
                  updateSettings({
                    ambientGlowIntensity:
                      state.settings.ambientGlowIntensity === 'balanced' ? 'subtle' : 'balanced',
                  })
                }
              >
                {state.settings.ambientGlowIntensity === 'balanced' ? 'Balanced' : 'Subtle'}
              </button>
            </div>
          </div>
        </article>

        <article className="os-panel">
          <div className="os-panel-header">
            <div>
              <h2 className="os-panel-title">Dashboard & Local Storage</h2>
              <p className="os-panel-subtitle">Manage visible widgets and reset data</p>
            </div>
            <span className="os-icon-tile">
              <Database size={16} />
            </span>
          </div>

          <div className="form-stack">
            <div className="os-subcard">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ fontSize: '13px', fontWeight: 500 }}>Widget Visibility</span>
                <button type="button" className="mini-ctrl-btn" onClick={resetWidgetLayout}>
                  Reset Layout
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {state.widgets.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className={`pill-tab ${w.visible ? 'active' : ''}`}
                    onClick={() => toggleWidgetVisibility(w.id)}
                  >
                    {w.title}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="os-subcard"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <HardDrive size={16} style={{ color: 'var(--accent-bright)' }} />
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 500 }}>Local Storage Used</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    Stored locally on this machine
                  </div>
                </div>
              </div>
              <span className="badge-delta accent tabular">{storageKb} KB</span>
            </div>

            <div className="os-subcard">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 500 }}>Backup &amp; Restore</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    Download your OS data as a file or restore from a saved backup
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button type="button" className="os-btn os-btn-primary" onClick={handleExportBackup}>
                    <Download size={13} />
                    Export Backup
                  </button>
                  <button
                    type="button"
                    className="os-btn"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={13} />
                    Import Backup
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportFile}
                    style={{ display: 'none' }}
                  />
                </div>
              </div>
              {backupStatus && (
                <div
                  style={{
                    marginTop: '8px',
                    fontSize: '11.5px',
                    color: backupStatus.tone === 'ok' ? 'var(--emerald)' : 'var(--rose)',
                  }}
                >
                  {backupStatus.text}
                </div>
              )}
            </div>

            <div
              className="os-subcard"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div>
                <div style={{ fontSize: '13px', fontWeight: 500 }}>Clear All Data</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  Return Jarvis to a clean, empty fresh canvas
                </div>
              </div>

              {!confirmReset ? (
                <button type="button" className="os-btn" onClick={() => setConfirmReset(true)}>
                  <RotateCcw size={13} />
                  Clear Data
                </button>
              ) : (
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="os-btn os-btn-ghost"
                    onClick={() => setConfirmReset(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="os-btn"
                    style={{
                      color: 'var(--rose)',
                      borderColor: 'rgba(248, 113, 113, 0.35)',
                    }}
                    onClick={() => {
                      resetAllData()
                      setConfirmReset(false)
                    }}
                  >
                    Confirm Clear
                  </button>
                </div>
              )}
            </div>
          </div>
        </article>
      </div>
    </section>
  )
}
