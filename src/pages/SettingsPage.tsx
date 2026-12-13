import { useRef, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  Camera,
  Cloud,
  Cpu,
  Database,
  Download,
  HardDrive,
  LogOut,
  RefreshCw,
  RotateCcw,
  Sliders,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react'
import { AvatarBadge } from '../components/AvatarBadge'
import { AvatarCropModal } from '../components/AvatarCropModal'
import { AVATAR_PRESETS, parsePresetAvatarId } from '../utils/avatarPresets'
import { useJarvis } from '../store/useJarvis'
import { estimateStorageBytes } from '../store/storage'
import { useAppUpdater } from '../utils/appUpdater'
import {
  ELEVENLABS_JARVIS_PRESETS,
  OPENAI_TTS_VOICES,
  speakWithJarvisEngine,
} from '../utils/jarvisSpeech'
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
    cloudSync,
    saveCloudConfig,
    clearCloudConfig,
    signInCloud,
    signUpCloud,
    signOutCloud,
    syncNow,
  } = useJarvis()
  const [confirmReset, setConfirmReset] = useState(false)
  const [backupStatus, setBackupStatus] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [supaUrl, setSupaUrl] = useState('')
  const [supaKey, setSupaKey] = useState('')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authMsg, setAuthMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [authBusy, setAuthBusy] = useState(false)
  const [updateCheckNote, setUpdateCheckNote] = useState<string | null>(null)
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const testHandleRef = useRef<SpeechHandle | null>(null)
  const appUpdater = useAppUpdater()

  const activePresetId = parsePresetAvatarId(state.settings.operatorAvatar)
  const activePreset = activePresetId ? AVATAR_PRESETS.find((p) => p.id === activePresetId) : null
  const hasCustomPhoto = Boolean(state.settings.operatorAvatar?.startsWith('data:image/'))

  const storageKb = (estimateStorageBytes() / 1024).toFixed(2)
  const voiceProvider = state.settings.voiceProvider ?? 'browser'
  const llmProvider = state.settings.llmProvider ?? 'auto'
  const researchCount = state.notes.filter(
    (n) =>
      n.category === 'Research' ||
      (n.tags ?? []).some((t) => /research|study|book|workout|wealth/i.test(t))
  ).length

  function handleTestVoice() {
    testHandleRef.current?.stop()
    const op = state.settings.operatorName?.trim()
    testHandleRef.current = speakWithJarvisEngine({
      text: op
        ? `At your service, ${op}. All local systems are online and calibrated.`
        : 'At your service. All local systems are online and calibrated.',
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

  function handleSaveSupabase(e: React.FormEvent) {
    e.preventDefault()
    const ok = saveCloudConfig(supaUrl, supaKey)
    if (!ok) {
      setAuthMsg({
        tone: 'err',
        text: 'Enter a valid Supabase Project URL (https://...) and anon key.',
      })
      return
    }
    setSupaUrl('')
    setSupaKey('')
    setAuthMsg({ tone: 'ok', text: 'Supabase connected! Sign in or create an account below.' })
  }

  async function handleCloudAuth(mode: 'signin' | 'signup') {
    if (!authEmail.trim() || authPassword.length < 6) {
      setAuthMsg({ tone: 'err', text: 'Enter your email and a password (6+ characters).' })
      return
    }
    setAuthBusy(true)
    setAuthMsg(null)
    const res =
      mode === 'signin'
        ? await signInCloud(authEmail, authPassword)
        : await signUpCloud(authEmail, authPassword)
    setAuthBusy(false)

    if (!res.ok) {
      setAuthMsg({ tone: 'err', text: res.error ?? 'Authentication failed.' })
    } else if ('needsConfirmation' in res && res.needsConfirmation) {
      setAuthMsg({
        tone: 'ok',
        text: 'Account created! Check your email to confirm, then sign in.',
      })
    } else {
      setAuthPassword('')
      setAuthMsg({ tone: 'ok', text: 'Signed in — PC & phone sync is now active.' })
    }
  }

  function handleAvatarFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setAvatarError('Please choose an image file (JPG, PNG, or WebP).')
      return
    }
    setAvatarError(null)
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropImageSrc(reader.result)
      }
    }
    reader.onerror = () => setAvatarError('Could not read that image file.')
    reader.readAsDataURL(file)
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <div className="page-header-eyebrow">SYSTEM PREFERENCES</div>
          <h1>Settings</h1>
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
            <div className="os-subcard">
              <div className="avatar-studio-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <span className="avatar-preview-lg">
                    <AvatarBadge
                      avatar={state.settings.operatorAvatar}
                      name={state.settings.operatorName}
                      size={50}
                    />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: 500 }}>Profile Picture</div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {hasCustomPhoto
                        ? 'Custom photo active · Syncs across devices'
                        : activePreset
                          ? `${activePreset.label} — ${activePreset.motto}`
                          : 'Upload your own photo or pick a Higher-Self emblem'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="os-btn os-btn-primary"
                    onClick={() => avatarInputRef.current?.click()}
                  >
                    <Camera size={13} />
                    {hasCustomPhoto ? 'Change Photo' : 'Upload Photo'}
                  </button>
                  {(hasCustomPhoto || activePreset) && (
                    <button
                      type="button"
                      className="os-btn os-btn-ghost"
                      onClick={() => {
                        updateSettings({ operatorAvatar: undefined })
                        setAvatarError(null)
                      }}
                      title="Reset to default initials"
                    >
                      <Trash2 size={13} />
                      Reset
                    </button>
                  )}
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarFileSelect}
                    style={{ display: 'none' }}
                  />
                </div>
              </div>

              <div className="avatar-preset-grid" role="group" aria-label="Inspiring avatar presets">
                {AVATAR_PRESETS.map((preset) => {
                  const selected = activePresetId === preset.id
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`avatar-preset-btn ${selected ? 'active' : ''}`}
                      title={preset.motto}
                      onClick={() => {
                        setAvatarError(null)
                        updateSettings({
                          operatorAvatar: selected ? undefined : `preset:${preset.id}`,
                        })
                      }}
                    >
                      <span className="avatar-preset-thumb">
                        <AvatarBadge avatar={`preset:${preset.id}`} size={24} />
                      </span>
                      <span className="avatar-preset-label">{preset.label}</span>
                    </button>
                  )
                })}
              </div>

              {avatarError && (
                <div style={{ marginTop: '8px', fontSize: '11.5px', color: 'var(--rose)' }}>
                  {avatarError}
                </div>
              )}
            </div>

            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="operator-name-setting">Your Name</label>
                <input
                  id="operator-name-setting"
                  value={state.settings.operatorName}
                  placeholder="Enter your name"
                  onChange={(e) => updateSettings({ operatorName: e.target.value })}
                />
              </div>

              <div className="field-group">
                <label htmlFor="phonetic-name-setting">Spoken Pronunciation</label>
                <input
                  id="phonetic-name-setting"
                  value={state.settings.phoneticOperatorName ?? ''}
                  placeholder="Optional"
                  onChange={(e) => updateSettings({ phoneticOperatorName: e.target.value })}
                />
              </div>
            </div>

            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="system-title-setting">Sidebar Subtitle</label>
                <input
                  id="system-title-setting"
                  value={state.settings.systemTitle}
                  placeholder="Optional subtitle"
                  onChange={(e) => updateSettings({ systemTitle: e.target.value })}
                />
              </div>

              <div className="field-group">
                <label htmlFor="home-address-setting">Home / Starting Address (for AI route planning)</label>
                <input
                  id="home-address-setting"
                  value={state.settings.homeAddress ?? ''}
                  placeholder="e.g. Auburn, WA or street address"
                  onChange={(e) => updateSettings({ homeAddress: e.target.value })}
                />
              </div>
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

              <div className="pill-tabs" style={{ marginBottom: '10px', flexWrap: 'wrap' }}>
                {(
                  [
                    { id: 'browser', label: 'Browser Built-In (Free)' },
                    { id: 'elevenlabs', label: 'ElevenLabs Neural (Free Tier)' },
                    { id: 'openai-tts', label: 'OpenAI Neural' },
                    { id: 'local-tts', label: 'Local Kokoro / Piper' },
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
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  <strong>Free cinematic voice tip:</strong> Open JARVIS in <strong>Microsoft Edge</strong> on Windows/Mac to automatically unlock Microsoft&apos;s free <strong>Ryan Online (Natural)</strong> &amp; <strong>Thomas Online (Natural)</strong> British neural voices, or use <strong>ElevenLabs (Free 10k chars/mo)</strong> on Chrome &amp; iPhone.
                </div>
              )}

              {voiceProvider === 'elevenlabs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div className="field-row-2">
                    <div className="field-group">
                      <label htmlFor="el-voice-preset">British JARVIS Voice Preset</label>
                      <select
                        id="el-voice-preset"
                        value={
                          ELEVENLABS_JARVIS_PRESETS.some(
                            (p) => p.id !== 'custom' && p.id === (state.settings.elevenLabsVoiceId || ELEVENLABS_JARVIS_PRESETS[0].id)
                          )
                            ? state.settings.elevenLabsVoiceId || ELEVENLABS_JARVIS_PRESETS[0].id
                            : 'custom'
                        }
                        onChange={(e) => {
                          if (e.target.value !== 'custom') {
                            updateSettings({ elevenLabsVoiceId: e.target.value })
                          } else {
                            updateSettings({ elevenLabsVoiceId: '' })
                          }
                        }}
                      >
                        {ELEVENLABS_JARVIS_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field-group">
                      <label htmlFor="el-api-key">ElevenLabs API Key (free tier at elevenlabs.io)</label>
                      <input
                        id="el-api-key"
                        type="password"
                        value={state.settings.elevenLabsApiKey ?? ''}
                        placeholder="sk_... (stored locally)"
                        onChange={(e) => updateSettings({ elevenLabsApiKey: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="field-group">
                    <label htmlFor="el-voice-id">Custom Voice ID (optional — pre-selected: George British)</label>
                    <input
                      id="el-voice-id"
                      value={state.settings.elevenLabsVoiceId ?? ELEVENLABS_JARVIS_PRESETS[0].id}
                      placeholder={ELEVENLABS_JARVIS_PRESETS[0].id}
                      onChange={(e) => updateSettings({ elevenLabsVoiceId: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {voiceProvider === 'openai-tts' && (
                <div className="field-row-2">
                  <div className="field-group">
                    <label htmlFor="oai-tts-voice">Neural Voice Profile</label>
                    <select
                      id="oai-tts-voice"
                      value={state.settings.openaiTtsVoice ?? 'onyx'}
                      onChange={(e) => updateSettings({ openaiTtsVoice: e.target.value })}
                    >
                      {OPENAI_TTS_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field-group">
                    <label htmlFor="oai-tts-key-hint">Uses your OpenAI API Key below</label>
                    <input
                      id="oai-tts-key-hint"
                      type="password"
                      value={state.settings.openaiApiKey ?? ''}
                      placeholder="sk-... (stored locally)"
                      onChange={(e) => updateSettings({ openaiApiKey: e.target.value })}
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
                    <div style={{ fontSize: '13px', fontWeight: 500 }}>J.A.R.V.I.S. Reasoning, Web Research &amp; Learning Brain</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      Live trusted web research &amp; memory active · add a free Gemini or Groq key for Alexa/GPT-level intelligence
                    </div>
                  </div>
                </div>
              </div>

              <div className="pill-tabs" style={{ marginBottom: '10px', flexWrap: 'wrap' }}>
                {(
                  [
                    { id: 'auto', label: 'Auto Ensemble (Best Free AI)' },
                    { id: 'gemini', label: 'Gemini' },
                    { id: 'groq', label: 'Groq' },
                    { id: 'openrouter', label: 'OpenRouter Free' },
                    { id: 'ollama', label: 'Ollama (Local)' },
                    { id: 'openai', label: 'OpenAI' },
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

              {(llmProvider === 'auto' || llmProvider === 'local-rules') && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    <strong>Smart Multi-Model Router:</strong> Link any combination of your free keys below—JARVIS picks the fastest or deepest AI per task (deep reasoning, ChatGPT-style conversation, coding, OS automation, web research) and automatically fails over if one hits a limit.
                  </div>
                  <div className="field-row-2">
                    <div className="field-group">
                      <label htmlFor="ensemble-gemini-key">Gemini Key (aistudio.google.com/apikey)</label>
                      <input
                        id="ensemble-gemini-key"
                        type="password"
                        value={state.settings.geminiApiKey ?? ''}
                        placeholder="AIza... (Free Gemini 3.8 Flash / Pro)"
                        onChange={(e) => updateSettings({ geminiApiKey: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="ensemble-groq-key">Groq Key (console.groq.com/keys)</label>
                      <input
                        id="ensemble-groq-key"
                        type="password"
                        value={state.settings.groqApiKey ?? ''}
                        placeholder="gsk_... (Free Llama 3.3 70B)"
                        onChange={(e) => updateSettings({ groqApiKey: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="field-row-2">
                    <div className="field-group">
                      <label htmlFor="ensemble-or-key">OpenRouter Key (openrouter.ai/keys)</label>
                      <input
                        id="ensemble-or-key"
                        type="password"
                        value={state.settings.openrouterApiKey ?? ''}
                        placeholder="sk-or-... (Free DeepSeek R1 / Llama)"
                        onChange={(e) => updateSettings({ openrouterApiKey: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="ensemble-openai-key">OpenAI Key (optional)</label>
                      <input
                        id="ensemble-openai-key"
                        type="password"
                        value={state.settings.openaiApiKey ?? ''}
                        placeholder="sk-... (optional)"
                        onChange={(e) => updateSettings({ openaiApiKey: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {llmProvider === 'openrouter' && (
                <div className="field-row-2">
                  <div className="field-group">
                    <label htmlFor="openrouter-model">OpenRouter Model</label>
                    <input
                      id="openrouter-model"
                      value={state.settings.openrouterModel ?? 'meta-llama/llama-3.3-70b-instruct:free'}
                      placeholder="meta-llama/llama-3.3-70b-instruct:free"
                      onChange={(e) => updateSettings({ openrouterModel: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="openrouter-key">OpenRouter Key (openrouter.ai/keys)</label>
                    <input
                      id="openrouter-key"
                      type="password"
                      value={state.settings.openrouterApiKey ?? ''}
                      placeholder="sk-or-... (stored locally)"
                      onChange={(e) => updateSettings({ openrouterApiKey: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {llmProvider === 'gemini' && (
                <div className="field-row-2">
                  <div className="field-group">
                    <label htmlFor="gemini-model">Gemini Model</label>
                    <input
                      id="gemini-model"
                      value={state.settings.geminiModel ?? 'gemini-3.8-flash'}
                      placeholder="gemini-3.8-flash"
                      onChange={(e) => updateSettings({ geminiModel: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="gemini-key">Free Gemini Key (aistudio.google.com/apikey)</label>
                    <input
                      id="gemini-key"
                      type="password"
                      value={state.settings.geminiApiKey ?? ''}
                      placeholder="AIza... (stored locally)"
                      onChange={(e) => updateSettings({ geminiApiKey: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {llmProvider === 'groq' && (
                <div className="field-row-2">
                  <div className="field-group">
                    <label htmlFor="groq-model">Groq Model</label>
                    <input
                      id="groq-model"
                      value={state.settings.groqModel ?? 'llama-3.3-70b-versatile'}
                      placeholder="llama-3.3-70b-versatile"
                      onChange={(e) => updateSettings({ groqModel: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="groq-key">Free Groq Key (console.groq.com/keys)</label>
                    <input
                      id="groq-key"
                      type="password"
                      value={state.settings.groqApiKey ?? ''}
                      placeholder="gsk_... (stored locally)"
                      onChange={(e) => updateSettings({ groqApiKey: e.target.value })}
                    />
                  </div>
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
                    <strong>{researchCount}</strong> research notes &amp; <strong>{(state.aiMemories ?? []).length}</strong> learned memories active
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
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13px', fontWeight: 500 }}>
                  <span>App Updates</span>
                  {appUpdater.updateAvailable && (
                    <span className="badge-delta accent" style={{ fontSize: '10px' }}>
                      Update Ready
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {appUpdater.updateAvailable
                    ? 'A newer version of JARVIS is live — tap Update Now to apply.'
                    : updateCheckNote ??
                      `Auto-updates on launch & resume${
                        appUpdater.lastCheckedAt ? ` · Checked ${appUpdater.lastCheckedAt}` : ''
                      }`}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {appUpdater.updateAvailable ? (
                  <button
                    type="button"
                    className="os-btn os-btn-primary"
                    onClick={() => void appUpdater.applyUpdate()}
                  >
                    <RefreshCw size={13} />
                    Update Now
                  </button>
                ) : (
                  <button
                    type="button"
                    className="os-btn"
                    disabled={appUpdater.checking}
                    onClick={() => {
                      setUpdateCheckNote(null)
                      void appUpdater.checkNow().then((found) => {
                        if (!found) {
                          setUpdateCheckNote('Up to date · Latest version active')
                        }
                      })
                    }}
                  >
                    <RefreshCw size={13} />
                    {appUpdater.checking ? 'Checking...' : 'Check Updates'}
                  </button>
                )}
              </div>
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

      {/* Cloud Sync (Windows PC <-> iPhone / Android) */}
      <article className="os-panel" style={{ marginTop: '16px' }}>
        <div className="os-panel-header">
          <div>
            <h2 className="os-panel-title">Cloud Sync (PC ↔ Phone)</h2>
            <p className="os-panel-subtitle">
              Keep your Windows app and phone live-synced in real time using Supabase
            </p>
          </div>
          <span className="os-icon-tile">
            <Cloud
              size={16}
              style={{
                color: cloudSync.userId ? 'var(--emerald)' : 'var(--text-muted)',
              }}
            />
          </span>
        </div>

        {!cloudSync.configured ? (
          <form className="form-stack" onSubmit={handleSaveSupabase}>
            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="supa-url">Supabase Project URL</label>
                <input
                  id="supa-url"
                  value={supaUrl}
                  onChange={(e) => setSupaUrl(e.target.value)}
                  placeholder="https://xxxxx.supabase.co"
                />
              </div>
              <div className="field-group">
                <label htmlFor="supa-key">Supabase Anon Public Key</label>
                <input
                  id="supa-key"
                  value={supaKey}
                  onChange={(e) => setSupaKey(e.target.value)}
                  placeholder="eyJ..."
                />
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <button type="submit" className="os-btn os-btn-primary">
                <Cloud size={13} />
                Connect Supabase
              </button>
              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                Stored locally on this device (or configured via Vercel env vars for all devices).
              </span>
            </div>
          </form>
        ) : !cloudSync.userId ? (
          <div className="form-stack">
            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="cloud-email">Email</label>
                <input
                  id="cloud-email"
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="field-group">
                <label htmlFor="cloud-pass">Password</label>
                <input
                  id="cloud-pass"
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="6+ characters"
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="os-btn os-btn-primary"
                disabled={authBusy}
                onClick={() => void handleCloudAuth('signin')}
              >
                {authBusy ? 'Signing in...' : 'Sign In'}
              </button>
              <button
                type="button"
                className="os-btn"
                disabled={authBusy}
                onClick={() => void handleCloudAuth('signup')}
              >
                Create Account
              </button>
              {!cloudSync.fromEnv && (
                <button
                  type="button"
                  className="os-btn os-btn-ghost"
                  onClick={clearCloudConfig}
                >
                  Change Project
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            className="os-subcard"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="status-pulse" />
                <strong style={{ fontSize: '13.5px' }}>
                  Synced as {cloudSync.userEmail}
                </strong>
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                {cloudSync.status === 'syncing'
                  ? 'Saving changes to cloud...'
                  : cloudSync.status === 'error'
                    ? `Sync error: ${cloudSync.error}`
                    : `Auto-sync active${cloudSync.lastSyncedAt ? ` · Last synced ${cloudSync.lastSyncedAt}` : ''}`}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="os-btn"
                onClick={() => void syncNow()}
              >
                <RefreshCw size={13} />
                Sync Now
              </button>
              <button
                type="button"
                className="os-btn os-btn-ghost"
                onClick={() => void signOutCloud()}
              >
                <LogOut size={13} />
                Sign Out
              </button>
            </div>
          </div>
        )}

        {authMsg && (
          <div
            style={{
              marginTop: '10px',
              fontSize: '12px',
              color: authMsg.tone === 'ok' ? 'var(--emerald)' : 'var(--rose)',
            }}
          >
            {authMsg.text}
          </div>
        )}
      </article>

      {cropImageSrc && (
        <AvatarCropModal
          key={cropImageSrc}
          imageSrc={cropImageSrc}
          onCancel={() => setCropImageSrc(null)}
          onSave={(croppedDataUrl) => {
            updateSettings({ operatorAvatar: croppedDataUrl })
            setCropImageSrc(null)
          }}
        />
      )}
    </section>
  )
}
