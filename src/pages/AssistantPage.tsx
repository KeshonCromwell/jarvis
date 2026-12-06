import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUp, CheckCircle2, Mic, MicOff, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import IntelligenceCore from '../components/IntelligenceCore'
import type { CoreActivityMode } from '../components/IntelligenceCore'
import VoiceWaveform from '../components/VoiceWaveform'
import type { VoiceWaveState } from '../components/VoiceWaveform'
import { useJarvis } from '../store/useJarvis'
import { runJarvisCommand } from '../utils/assistantEngine'
import { rankJarvisVoice, speakWithJarvisEngine } from '../utils/jarvisSpeech'
import type { SpeechHandle } from '../utils/jarvisSpeech'

interface NeuralMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  timestamp: string
  actions?: string[]
}

interface SpeechRecLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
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
    addPriority,
    addNote,
    addEquipment,
    setWorkoutsSplit,
    addTransaction,
    addResponsibility,
  } = useJarvis()
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<NeuralMessage[]>([])
  const [isThinking, setIsThinking] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('')
  const [micNote, setMicNote] = useState<string | null>(null)

  const chamberRef = useRef<HTMLElement>(null)
  const voiceAmpRef = useRef<number>(0)
  const micLevelRef = useRef<number>(0)
  const ttsLevelRef = useRef<number>(0)
  const speechHandleRef = useRef<SpeechHandle | null>(null)
  const streamEndRef = useRef<HTMLDivElement>(null)
  const timersRef = useRef<number[]>([])
  const msgSeqRef = useRef(1)

  const audioCtxRef = useRef<AudioContext | null>(null)
  const micStreamRef = useRef<MediaStream | null>(null)
  const micRafRef = useRef<number>(0)
  const recognitionRef = useRef<SpeechRecLike | null>(null)

  useEffect(() => {
    streamEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isThinking])

  const stopMicResources = useCallback(() => {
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
    const timers = timersRef.current
    return () => {
      timers.forEach((id) => window.clearTimeout(id))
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
        },
      })
    },
    [selectedVoiceURI, state.settings, voiceEnabled, voices]
  )

  const transmitPrompt = useCallback(
    (rawText: string) => {
      const trimmed = rawText.trim()
      if (!trimmed || isThinking) return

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
      setIsThinking(true)
      setMicNote(null)

      void runJarvisCommand({
        prompt: trimmed,
        history: historySnapshot,
        state,
        actions: {
          setActiveSection,
          addPriority,
          addNote,
          addEquipment,
          setWorkoutsSplit,
          addTransaction,
          addResponsibility,
        },
      }).then((result) => {
        const aiId = msgSeqRef.current++
        const aiMsg: NeuralMessage = {
          id: `a-${aiId}`,
          role: 'assistant',
          text: result.reply,
          timestamp: formatTimeNow(),
          actions: result.executedActions,
        }
        setMessages((prev) => [...prev, aiMsg])
        setIsThinking(false)
        speakResponse(result.reply)
      })
    },
    [
      addEquipment,
      addNote,
      addPriority,
      addResponsibility,
      addTransaction,
      isThinking,
      messages,
      setActiveSection,
      setWorkoutsSplit,
      speakResponse,
      state,
    ]
  )

  async function toggleMicListening() {
    if (isListening) {
      stopMicResources()
      return
    }

    setMicNote(null)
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
        // Calm attack / relaxed release envelope so voice feels silky and smooth
        const rate = rawLevel > smoothedMic ? 0.12 : 0.045
        smoothedMic += (rawLevel - smoothedMic) * rate
        micLevelRef.current = smoothedMic
        micRafRef.current = requestAnimationFrame(sampleMic)
      }
      micRafRef.current = requestAnimationFrame(sampleMic)

      // Attach browser SpeechRecognition if available for automatic voice-to-prompt
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecLike
        webkitSpeechRecognition?: new () => SpeechRecLike
      }
      const RecClass = win.SpeechRecognition || win.webkitSpeechRecognition
      if (RecClass) {
        const rec = new RecClass()
        rec.continuous = false
        rec.interimResults = true
        rec.lang = 'en-US'
        rec.onresult = (ev) => {
          let transcript = ''
          for (let i = 0; i < ev.results.length; i++) {
            transcript += ev.results[i][0]?.transcript ?? ''
          }
          setInput(transcript)
        }
        rec.onerror = () => {
          stopMicResources()
        }
        rec.onend = () => {
          stopMicResources()
        }
        recognitionRef.current = rec
        rec.start()
      }
    } catch {
      setMicNote('Microphone unavailable — type below or grant mic access for live audio wave.')
      stopMicResources()
    }
  }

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
  const hasConversation = messages.length > 0

  return (
    <section
      ref={chamberRef}
      className="assistant-chamber"
      data-wave-state={waveState}
      aria-label="JARVIS Neural Interface"
    >
      {/* Ambient Edge LED Glow Overlay (simulates whole-house LED bus radiating on speech) */}
      <div className="chamber-led-ambient" aria-hidden="true" />

      {/* Full-bleed Living Stark Holographic Neural Core */}
      <div className="assistant-core-backdrop" aria-hidden="true">
        <IntelligenceCore
          mode={coreMode}
          elevated={hasConversation}
          voiceAmpRef={voiceAmpRef}
          className="assistant-core-canvas"
        />
      </div>

      {/* Minimal Top Utility Controls */}
      <header className="assistant-hud-top">
        <div />

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {voiceEnabled && voices.length > 0 && state.settings.voiceProvider === 'browser' && (
            <select
              className="assistant-voice-select"
              value={selectedVoiceURI}
              onChange={(e) => setSelectedVoiceURI(e.target.value)}
              aria-label="Select voice"
              title="Browser speech voice"
            >
              {voices.slice(0, 12).map((v) => (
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
            title={voiceEnabled ? 'Mute voice' : 'Enable voice'}
          >
            {voiceEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
          </button>

          {hasConversation && (
            <button
              type="button"
              className="assistant-clear-btn"
              onClick={() => {
                speechHandleRef.current?.stop()
                setIsSpeaking(false)
                setMessages([])
              }}
              title="Clear thread"
            >
              <RotateCcw size={12} />
              Clear
            </button>
          )}
        </div>
      </header>

      {/* Center Stage: Open Void + Ball OR Clean Conversation Stream */}
      <div className={`assistant-stage-body ${hasConversation ? 'has-chat' : 'empty'}`}>
        {!hasConversation ? (
          <div className="assistant-empty-hero">
            <div className="assistant-hero-spacer" />
          </div>
        ) : (
          <div className="assistant-thread-scroll">
            <div className="assistant-thread-inner">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`assistant-msg ${msg.role === 'user' ? 'user' : 'ai'}`}
                >
                  <div className="assistant-msg-meta">
                    <span>{msg.role === 'user' ? 'YOU' : 'J.A.R.V.I.S.'}</span>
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
              ))}

              {isThinking && (
                <div className="assistant-msg ai">
                  <div className="assistant-msg-meta">
                    <span>J.A.R.V.I.S.</span>
                  </div>
                  <div className="assistant-thinking-pill">
                    <span className="assistant-thinking-dots">
                      <span />
                      <span />
                      <span />
                    </span>
                    <span>Analyzing neural telemetry...</span>
                  </div>
                </div>
              )}

              <div ref={streamEndRef} />
            </div>
          </div>
        )}
      </div>

      {/* Live Flatline -> Voice Oscilloscope Ribbon */}
      <VoiceWaveform
        state={waveState}
        micLevelRef={micLevelRef}
        ttsLevelRef={ttsLevelRef}
        onLedIntensity={handleLedIntensity}
      />

      {micNote && <div className="assistant-mic-note">{micNote}</div>}

      {/* Bottom Floating Command Dock */}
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
            onClick={toggleMicListening}
            title={isListening ? 'Stop voice capture' : 'Speak into microphone'}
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
                ? 'Listening...'
                : 'Message J.A.R.V.I.S...'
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
