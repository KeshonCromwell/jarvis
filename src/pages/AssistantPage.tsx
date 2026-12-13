import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  Mic,
  MicOff,
  Play,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import HolographicMapHud from '../components/HolographicMapHud'
import type { HudSpatialMode } from '../components/HolographicMapHud'
import IntelligenceCore from '../components/IntelligenceCore'
import type { CoreActivityMode } from '../components/IntelligenceCore'
import VoiceWaveform from '../components/VoiceWaveform'
import type { VoiceWaveState } from '../components/VoiceWaveform'
import { useJarvis } from '../store/useJarvis'
import { runJarvisCommand } from '../utils/assistantEngine'
import { rankJarvisVoice, speakWithJarvisEngine } from '../utils/jarvisSpeech'
import type { SpeechHandle } from '../utils/jarvisSpeech'
import {
  computeNavigationRoute,
  fetchWeatherForCoords,
  geocodeLocation,
  type GeoPlace,
  type MediaProjection,
  type RouteResult,
  type WeatherTelemetry,
} from '../utils/liveIntel'

interface NeuralMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  timestamp: string
  actions?: string[]
  provider?: string
}

interface SpeechRecLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

const DEFAULT_PLACE: GeoPlace = {
  name: 'Seattle',
  displayName: 'Seattle, Washington, United States',
  lat: 47.6062,
  lon: -122.3321,
}

function formatTimeNow(): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date())
}

export default function AssistantPage() {
  const {
    state,
    setActiveSection,
    updateSettings,
    addPriority,
    togglePriority,
    addNote,
    addEquipment,
    setWorkoutsSplit,
    addTransaction,
    addResponsibility,
    addBill,
    logBillPayment,
    addProject,
    addAiMemory,
  } = useJarvis()

  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<NeuralMessage[]>([])
  const [transcriptOpen, setTranscriptOpen] = useState(false)
  const [isThinking, setIsThinking] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [handsFreeLoop, setHandsFreeLoop] = useState(false)
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('')
  const [micNote, setMicNote] = useState<string | null>(null)

  // On-demand holographic projections (never shown permanently by default!)
  const [spatialMode, setSpatialMode] = useState<HudSpatialMode>('core')
  const [focusPlace, setFocusPlace] = useState<GeoPlace>(DEFAULT_PLACE)
  const [route, setRoute] = useState<RouteResult | null>(null)
  const [weather, setWeather] = useState<WeatherTelemetry | null>(null)
  const [mediaProjection, setMediaProjection] = useState<MediaProjection | null>(null)
  const [activeEngineLabel, setActiveEngineLabel] = useState<string>('NEURAL CORE')

  const chamberRef = useRef<HTMLElement>(null)
  const voiceAmpRef = useRef<number>(0)
  const micLevelRef = useRef<number>(0)
  const ttsLevelRef = useRef<number>(0)
  const speechHandleRef = useRef<SpeechHandle | null>(null)
  const streamEndRef = useRef<HTMLDivElement>(null)
  const msgSeqRef = useRef(1)

  const audioCtxRef = useRef<AudioContext | null>(null)
  const micStreamRef = useRef<MediaStream | null>(null)
  const micRafRef = useRef<number>(0)
  const recognitionRef = useRef<SpeechRecLike | null>(null)
  const silenceSubmitTimerRef = useRef<number | null>(null)
  const transcriptBufferRef = useRef<string>('')
  const handsFreeRef = useRef(handsFreeLoop)
  useEffect(() => {
    handsFreeRef.current = handsFreeLoop
  }, [handsFreeLoop])

  // Silent background weather & geolocation context for accurate answers
  useEffect(() => {
    let active = true
    const loadWx = async (lat: number, lon: number, label: string) => {
      const wx = await fetchWeatherForCoords(lat, lon, label, true)
      if (active && wx) setWeather(wx)
    }

    const homeAddr = state.settings.homeAddress?.trim()
    if (homeAddr) {
      void geocodeLocation(homeAddr).then((geo) => {
        if (!active || !geo) return
        setFocusPlace(geo)
        void loadWx(geo.lat, geo.lon, geo.displayName)
      })
    } else {
      void loadWx(DEFAULT_PLACE.lat, DEFAULT_PLACE.lon, DEFAULT_PLACE.displayName)
    }

    if (!homeAddr && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (!active) return
          const coordsPlace: GeoPlace = {
            name: 'Local Sector',
            displayName: `${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°`,
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          }
          setFocusPlace(coordsPlace)
          void loadWx(pos.coords.latitude, pos.coords.longitude, 'Local Sector')
        },
        () => {},
        { timeout: 3500, maximumAge: 600000 }
      )
    }
    return () => {
      active = false
    }
  }, [state.settings.homeAddress])

  useEffect(() => {
    if (transcriptOpen) {
      streamEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, isThinking, transcriptOpen])

  const stopMicResources = useCallback(() => {
    if (silenceSubmitTimerRef.current !== null) {
      window.clearTimeout(silenceSubmitTimerRef.current)
      silenceSubmitTimerRef.current = null
    }
    cancelAnimationFrame(micRafRef.current)
    micLevelRef.current = 0
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop())
      micStreamRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // Ignore
      }
      recognitionRef.current = null
    }
    setIsListening(false)
  }, [])

  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices()
      if (list.length === 0) return
      const sorted = [...list]
        .filter((v) => v.lang.toLowerCase().startsWith('en'))
        .sort((a, b) => rankJarvisVoice(b) - rankJarvisVoice(a))
      setVoices(sorted.length > 0 ? sorted : list)
      setSelectedVoiceURI((prev) => prev || (sorted[0]?.voiceURI ?? list[0]?.voiceURI ?? ''))
    }
    loadVoices()
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices)
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices)
    }
  }, [])

  useEffect(() => {
    return () => {
      stopMicResources()
      speechHandleRef.current?.stop()
    }
  }, [stopMicResources])

  const handleLedIntensity = useCallback((amp: number) => {
    voiceAmpRef.current = amp
    if (chamberRef.current) {
      chamberRef.current.style.setProperty('--led-intensity', amp.toFixed(3))
    }
  }, [])

  const startMicRef = useRef<() => void>(() => {})

  const speakResponse = useCallback(
    (text: string) => {
      speechHandleRef.current?.stop()
      speechHandleRef.current = speakWithJarvisEngine({
        text,
        settings: state.settings,
        voiceEnabled,
        selectedVoiceURI,
        voices,
        onAmp: (amp) => {
          ttsLevelRef.current = amp
        },
        onStart: () => setIsSpeaking(true),
        onEnd: () => {
          ttsLevelRef.current = 0
          setIsSpeaking(false)
          if (handsFreeRef.current) {
            window.setTimeout(() => {
              if (handsFreeRef.current) startMicRef.current()
            }, 250)
          }
        },
      })
    },
    [selectedVoiceURI, state.settings, voiceEnabled, voices]
  )

  const transmitPrompt = useCallback(
    (rawText: string) => {
      const trimmed = rawText.trim()
      if (!trimmed || isThinking) return

      speechHandleRef.current?.stop()
      setIsSpeaking(false)

      const nextId = msgSeqRef.current++
      const userMsg: NeuralMessage = {
        id: `u-${nextId}`,
        role: 'user',
        text: trimmed,
        timestamp: formatTimeNow(),
      }

      const historySnapshot = [...messages, userMsg].map((m) => ({
        role: m.role,
        text: m.text,
      }))

      setMessages((prev) => [...prev, userMsg])
      setInput('')
      transcriptBufferRef.current = ''
      setIsThinking(true)
      setMicNote(null)

      void runJarvisCommand({
        prompt: trimmed,
        history: historySnapshot,
        state,
        hud: { spatialMode, focusPlace, weather, route },
        actions: {
          setActiveSection,
          updateSettings,
          addPriority,
          togglePriority,
          addNote,
          addEquipment,
          setWorkoutsSplit,
          addTransaction,
          addResponsibility,
          addBill,
          logBillPayment,
          addProject,
          addAiMemory,
        },
      }).then((result) => {
        if (result.hudEffect) {
          if (result.hudEffect.spatialMode) setSpatialMode(result.hudEffect.spatialMode)
          if (result.hudEffect.focusPlace) setFocusPlace(result.hudEffect.focusPlace)
          if (result.hudEffect.route !== undefined) setRoute(result.hudEffect.route)
          if (result.hudEffect.weather !== undefined) setWeather(result.hudEffect.weather)
          if (result.hudEffect.mediaProjection !== undefined) {
            setMediaProjection(result.hudEffect.mediaProjection)
          }
        }
        setActiveEngineLabel(result.providerLabel.toUpperCase())

        const aiId = msgSeqRef.current++
        const aiMsg: NeuralMessage = {
          id: `a-${aiId}`,
          role: 'assistant',
          text: result.reply,
          timestamp: formatTimeNow(),
          actions: result.executedActions,
          provider: result.providerLabel,
        }
        setMessages((prev) => [...prev, aiMsg])
        setIsThinking(false)
        speakResponse(result.reply)
      })
    },
    [
      addAiMemory,
      addBill,
      addEquipment,
      addNote,
      addPriority,
      addProject,
      addResponsibility,
      addTransaction,
      focusPlace,
      isThinking,
      logBillPayment,
      messages,
      route,
      setActiveSection,
      setWorkoutsSplit,
      spatialMode,
      speakResponse,
      state,
      togglePriority,
      updateSettings,
      weather,
    ]
  )

  const toggleMicListening = useCallback(async () => {
    if (isListening) {
      stopMicResources()
      return
    }

    speechHandleRef.current?.stop()
    setIsSpeaking(false)
    setMicNote(null)
    transcriptBufferRef.current = ''

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      micStreamRef.current = stream
      const ctx = new AudioContext()
      audioCtxRef.current = ctx
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      const data = new Uint8Array(analyser.frequencyBinCount)

      setIsListening(true)

      let smoothedMic = 0
      const sampleMic = () => {
        if (!micStreamRef.current) return
        analyser.getByteTimeDomainData(data)
        let sumSq = 0
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128
          sumSq += norm * norm
        }
        const rms = Math.sqrt(sumSq / data.length)
        const rawLevel = Math.min(0.88, Math.pow(rms * 3.1, 0.85))
        const rate = rawLevel > smoothedMic ? 0.14 : 0.05
        smoothedMic += (rawLevel - smoothedMic) * rate
        micLevelRef.current = smoothedMic
        micRafRef.current = requestAnimationFrame(sampleMic)
      }
      micRafRef.current = requestAnimationFrame(sampleMic)

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecLike
        webkitSpeechRecognition?: new () => SpeechRecLike
      }
      const RecClass = win.SpeechRecognition || win.webkitSpeechRecognition
      if (RecClass) {
        const rec = new RecClass()
        rec.continuous = true
        rec.interimResults = true
        rec.lang = 'en-US'
        rec.onresult = (ev) => {
          let transcript = ''
          for (let i = 0; i < ev.results.length; i++) {
            transcript += ev.results[i][0]?.transcript ?? ''
          }
          const clean = transcript.trim()
          transcriptBufferRef.current = clean
          setInput(transcript)

          if (silenceSubmitTimerRef.current !== null) {
            window.clearTimeout(silenceSubmitTimerRef.current)
          }
          if (clean.length >= 2) {
            silenceSubmitTimerRef.current = window.setTimeout(() => {
              const spoken = transcriptBufferRef.current.trim()
              if (spoken) {
                stopMicResources()
                transmitPrompt(spoken)
              }
            }, 1150)
          }
        }
        rec.onerror = () => {
          stopMicResources()
        }
        rec.onend = () => {
          if (transcriptBufferRef.current.trim() && isListening) {
            const spoken = transcriptBufferRef.current.trim()
            stopMicResources()
            transmitPrompt(spoken)
          } else {
            stopMicResources()
          }
        }
        recognitionRef.current = rec
        rec.start()
      }
    } catch {
      setMicNote('Microphone unavailable — type below or grant mic access for voice control.')
      stopMicResources()
    }
  }, [isListening, stopMicResources, transmitPrompt])

  useEffect(() => {
    startMicRef.current = () => {
      if (!isListening) void toggleMicListening()
    }
  }, [isListening, toggleMicListening])

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (isListening) stopMicResources()
    transmitPrompt(input)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (isListening) stopMicResources()
      transmitPrompt(input)
    }
  }

  async function handleMapSearchLocation(query: string) {
    const place = await geocodeLocation(query)
    if (!place) return
    setFocusPlace(place)
    setRoute(null)
    const wx = await fetchWeatherForCoords(place.lat, place.lon, place.displayName, true)
    if (wx) setWeather(wx)
  }

  async function handleMapNavigateRoute(fromQuery: string, toQuery: string) {
    const [orig, dest] = await Promise.all([geocodeLocation(fromQuery), geocodeLocation(toQuery)])
    if (!orig || !dest) return
    const nextRoute = await computeNavigationRoute(orig, dest)
    setRoute(nextRoute)
    setFocusPlace(dest)
    const wx = await fetchWeatherForCoords(dest.lat, dest.lon, dest.displayName, true)
    if (wx) setWeather(wx)
  }

  function handleLocateUserOnMap() {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextPlace: GeoPlace = {
          name: 'My Position',
          displayName: `GPS (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`,
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        }
        setFocusPlace(nextPlace)
        setRoute(null)
        const wx = await fetchWeatherForCoords(pos.coords.latitude, pos.coords.longitude, 'My Position', true)
        if (wx) setWeather(wx)
      },
      () => {}
    )
  }

  const waveState: VoiceWaveState = isSpeaking
    ? 'speaking'
    : isListening
      ? 'listening'
      : isThinking
        ? 'thinking'
        : input.trim().length > 0
          ? 'typing'
          : 'idle'

  const coreMode: CoreActivityMode = waveState
  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant') ?? null
  const isMapProjected = spatialMode === 'map' || spatialMode === 'globe'

  return (
    <section
      ref={chamberRef}
      className={`assistant-chamber pure-brain-mode ${isMapProjected ? 'hud-map-active' : ''}`}
      data-wave-state={waveState}
      aria-label="JARVIS Neural Brain"
    >
      <div className="chamber-led-ambient" aria-hidden="true" />

      {/* Unobstructed Stylized Holographic Orb in Dark Void */}
      {!isMapProjected && (
        <div className="assistant-core-backdrop" aria-hidden="true">
          <IntelligenceCore
            mode={coreMode}
            elevated={false}
            voiceAmpRef={voiceAmpRef}
            className="assistant-core-canvas"
          />
        </div>
      )}

      {/* Minimal Top Bar: Pure Brain Identity + Optional Transcript & Settings */}
      <header className="assistant-hud-top">
        <div className="assistant-hud-identity">
          <span className={`assistant-pulse-dot ${coreMode}`} />
          <span className="assistant-hud-code">J.A.R.V.I.S.</span>
          <span className="assistant-led-bus">{activeEngineLabel}</span>
        </div>

        <div className="assistant-hud-controls">
          <button
            type="button"
            className={`assistant-clear-btn ${handsFreeLoop ? 'active' : ''}`}
            onClick={() => {
              const next = !handsFreeLoop
              setHandsFreeLoop(next)
              if (next && !isListening) void toggleMicListening()
              if (!next && isListening) stopMicResources()
            }}
            title="Hands-free continuous voice loop"
          >
            <Radio size={12} />
            Auto-Voice
          </button>

          <button
            type="button"
            className={`assistant-clear-btn ${transcriptOpen ? 'active' : ''}`}
            onClick={() => setTranscriptOpen((v) => !v)}
            title="Open conversation transcript"
          >
            <MessageSquare size={12} />
            Transcript{messages.length > 0 ? ` (${messages.length})` : ''}
          </button>

          {voiceEnabled && voices.length > 0 && (state.settings.voiceProvider ?? 'browser') === 'browser' && (
            <select
              className="assistant-voice-select"
              value={selectedVoiceURI}
              onChange={(e) => setSelectedVoiceURI(e.target.value)}
              aria-label="Select voice"
              title="Browser speech voice"
            >
              {voices.slice(0, 10).map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name.replace(/Microsoft\s+|\s+-\s+English.*$/g, '')} ({v.lang})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            className={`assistant-clear-btn ${voiceEnabled ? 'active' : ''}`}
            onClick={() => {
              if (voiceEnabled) {
                speechHandleRef.current?.stop()
                setIsSpeaking(false)
              }
              setVoiceEnabled((v) => !v)
            }}
            aria-label={voiceEnabled ? 'Mute voice' : 'Enable voice'}
            title={voiceEnabled ? 'Mute voice' : 'Enable voice'}
          >
            {voiceEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
          </button>

          <button
            type="button"
            className="assistant-clear-btn"
            onClick={() => setActiveSection('settings')}
            title="AI Models & Voice Setup"
            aria-label="AI Models and Voice Setup"
          >
            <SlidersHorizontal size={12} />
          </button>
        </div>
      </header>

      {/* Center Stage: Open Void over Orb, OR On-Demand Projection ONLY when summoned */}
      <div className="assistant-stage-body">
        {isMapProjected && (
          <div className="hud-map-stage">
            <div className="hud-projection-bar">
              <span>ON-DEMAND SPATIAL PROJECTION</span>
              <button
                type="button"
                className="assistant-clear-btn"
                onClick={() => {
                  setSpatialMode('core')
                  setRoute(null)
                }}
              >
                <X size={12} />
                Dismiss
              </button>
            </div>
            <HolographicMapHud
              spatialMode={spatialMode === 'globe' ? 'globe' : 'map'}
              onSwitchMode={(m) => setSpatialMode(m)}
              focusPlace={focusPlace}
              route={route}
              weather={weather}
              onSearchLocation={(q) => void handleMapSearchLocation(q)}
              onNavigateRoute={(a, b) => void handleMapNavigateRoute(a, b)}
              onLocateUser={handleLocateUserOnMap}
              onFocusCoordinates={async (lat, lon) => {
                const pinned: GeoPlace = {
                  name: `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
                  displayName: `${lat.toFixed(3)}°, ${lon.toFixed(3)}°`,
                  lat,
                  lon,
                }
                setFocusPlace(pinned)
                const wx = await fetchWeatherForCoords(lat, lon, pinned.name, true)
                if (wx) setWeather(wx)
              }}
            />
          </div>
        )}

        {!isMapProjected && mediaProjection && (
          <div className="hud-media-projection">
            <div className="hud-media-card">
              <div className="hud-media-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  <Play size={14} style={{ color: '#e2e8f0', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="hud-media-title">{mediaProjection.title}</div>
                    <div className="hud-media-sub">{mediaProjection.subtitle}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="assistant-clear-btn"
                  onClick={() => setMediaProjection(null)}
                  aria-label="Dismiss media card"
                >
                  <X size={12} />
                </button>
              </div>
              {mediaProjection.summary && (
                <div className="hud-media-summary">{mediaProjection.summary}</div>
              )}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <a
                  href={mediaProjection.youtubeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="holo-map-btn primary"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={11} />
                  Open on YouTube
                </a>
                <a
                  href={mediaProjection.webUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="holo-map-btn"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={11} />
                  Source
                </a>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Transcript Slide-Over Drawer (Only visible when user clicks Transcript) */}
      {transcriptOpen && (
        <aside className="hud-transcript-drawer" aria-label="Conversation Transcript">
          <div className="hud-memory-header">
            <span>CONVERSATION LOG ({messages.length})</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              {messages.length > 0 && (
                <button
                  type="button"
                  className="assistant-clear-btn"
                  onClick={() => {
                    speechHandleRef.current?.stop()
                    setIsSpeaking(false)
                    setMessages([])
                  }}
                >
                  <RotateCcw size={11} />
                  Clear
                </button>
              )}
              <button
                type="button"
                className="assistant-clear-btn"
                onClick={() => setTranscriptOpen(false)}
                aria-label="Close transcript"
              >
                <X size={12} />
              </button>
            </div>
          </div>

          <div className="hud-transcript-scroll">
            {messages.length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '8px 0' }}>
                No conversation yet. Speak into the mic or type below—the text log stays tucked here so the neural core stays unobstructed.
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className={`assistant-msg ${msg.role === 'user' ? 'user' : 'ai'}`}>
                  <div className="assistant-msg-meta">
                    <span>{msg.role === 'user' ? 'YOU' : 'J.A.R.V.I.S.'}</span>
                    {msg.provider && (
                      <>
                        <span>·</span>
                        <span>{msg.provider}</span>
                      </>
                    )}
                    <span>·</span>
                    <span className="tabular">{msg.timestamp}</span>
                  </div>
                  <div className="assistant-msg-bubble">
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="assistant-action-chips">
                        {msg.actions.map((act, idx) => (
                          <span key={idx} className="badge-delta positive">
                            <CheckCircle2 size={11} />
                            {act}
                          </span>
                        ))}
                      </div>
                    )}
                    {msg.text.split('\n').map((line, i) => (
                      <p key={i}>{line || '\u00A0'}</p>
                    ))}
                  </div>
                </div>
              ))
            )}
            <div ref={streamEndRef} />
          </div>
        </aside>
      )}

      {/* Subtle Whisper Caption Strip (never covers the spinning orb!) */}
      {(isThinking || lastAssistantMsg) && (
        <div
          className="hud-whisper-strip"
          onClick={() => setTranscriptOpen(true)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setTranscriptOpen(true)
          }}
          title="Click to read full transcript"
        >
          {isThinking ? (
            <span className="hud-whisper-thinking">Analyzing...</span>
          ) : lastAssistantMsg ? (
            <>
              {lastAssistantMsg.actions && lastAssistantMsg.actions.length > 0 && (
                <span className="hud-whisper-action">{lastAssistantMsg.actions[0]}</span>
              )}
              <span className="hud-whisper-text">{lastAssistantMsg.text}</span>
            </>
          ) : null}
        </div>
      )}

      {/* Live Oscilloscope Ribbon */}
      <VoiceWaveform
        state={waveState}
        micLevelRef={micLevelRef}
        ttsLevelRef={ttsLevelRef}
        onLedIntensity={handleLedIntensity}
      />

      {micNote && <div className="assistant-mic-note">{micNote}</div>}

      {/* Minimal Floating Command Dock */}
      <div className="assistant-dock-wrap">
        <form
          className={`assistant-command-dock ${
            coreMode === 'typing' || coreMode === 'thinking' || coreMode === 'listening'
              ? 'active'
              : ''
          }`}
          onSubmit={handleFormSubmit}
        >
          <button
            type="button"
            className={`assistant-mic-btn ${isListening ? 'listening' : ''}`}
            onClick={() => void toggleMicListening()}
            title={isListening ? 'Stop voice capture' : 'Speak naturally (auto-sends on pause)'}
            aria-label={isListening ? 'Stop voice capture' : 'Speak into microphone'}
          >
            {isListening ? <Mic size={16} /> : <MicOff size={15} />}
          </button>

          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isListening
                ? 'Listening — speak naturally...'
                : 'Talk to J.A.R.V.I.S...'
            }
            aria-label="Message J.A.R.V.I.S."
          />

          <button
            type="submit"
            className="assistant-send-btn"
            disabled={!input.trim() || isThinking}
            aria-label="Send message"
          >
            <ArrowUp size={16} strokeWidth={2.2} />
          </button>
        </form>
      </div>
    </section>
  )
}
