import { User } from 'lucide-react'
import { AVATAR_PRESETS, parsePresetAvatarId } from '../utils/avatarPresets'

function renderPresetArtwork(presetId: string, accent: string) {
  switch (presetId) {
    case 'northstar':
      return (
        <svg viewBox="0 0 32 32" width="66%" height="66%" fill="none" aria-hidden="true">
          <path
            d="M16 2.5L19.1 12.9L29.5 16L19.1 19.1L16 29.5L12.9 19.1L2.5 16L12.9 12.9L16 2.5Z"
            fill={accent}
            fillOpacity="0.22"
            stroke={accent}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="16" r="2.2" fill={accent} />
        </svg>
      )
    case 'summit':
      return (
        <svg viewBox="0 0 32 32" width="66%" height="66%" fill="none" aria-hidden="true">
          <circle cx="22.5" cy="9.5" r="3" stroke={accent} strokeWidth="1.5" />
          <path
            d="M4.5 24.5L13.5 10.5L18.5 18L21.5 14L27.5 24.5H4.5Z"
            fill={accent}
            fillOpacity="0.2"
            stroke={accent}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      )
    case 'crown':
      return (
        <svg viewBox="0 0 32 32" width="64%" height="64%" fill="none" aria-hidden="true">
          <path
            d="M5.5 23.5L4.5 10.5L11 16L16 8L21 16L27.5 10.5L26.5 23.5H5.5Z"
            fill={accent}
            fillOpacity="0.22"
            stroke={accent}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M7.5 26.5H24.5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )
    case 'phoenix':
      return (
        <svg viewBox="0 0 32 32" width="66%" height="66%" fill="none" aria-hidden="true">
          <path
            d="M16 5L26 15.5L21.8 18.2L16 12.3L10.2 18.2L6 15.5L16 5Z"
            fill={accent}
            fillOpacity="0.25"
            stroke={accent}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M16 14.5L23.5 22L20.5 24.5L16 20L11.5 24.5L8.5 22L16 14.5Z"
            stroke={accent}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M16 23.5V27.5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )
    case 'reactor':
      return (
        <svg viewBox="0 0 32 32" width="68%" height="68%" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="10.5" stroke={accent} strokeWidth="1.4" strokeOpacity="0.65" />
          <circle cx="16" cy="16" r="6.5" stroke={accent} strokeWidth="1.5" strokeDasharray="3.5 2.5" />
          <circle cx="16" cy="16" r="2.8" fill={accent} />
        </svg>
      )
    case 'flame':
      return (
        <svg viewBox="0 0 32 32" width="64%" height="64%" fill="none" aria-hidden="true">
          <path
            d="M16.5 4.5C16.5 4.5 23.5 10.2 23.5 17.2C23.5 22.3 20.1 26.5 16 26.5C11.9 26.5 8.5 22.3 8.5 17.2C8.5 14 10.2 11.4 11.8 9.8C11.7 12.1 13.1 13.4 14.4 13.4C14 9.5 16.5 4.5 16.5 4.5Z"
            fill={accent}
            fillOpacity="0.22"
            stroke={accent}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M16 17.5C17.8 19 18.5 20.8 18.5 22.3C18.5 24.1 17.4 25.5 16 25.5C14.6 25.5 13.5 24.1 13.5 22.3C13.5 20.8 14.2 19 16 17.5Z"
            fill={accent}
            fillOpacity="0.55"
          />
        </svg>
      )
    case 'shield':
      return (
        <svg viewBox="0 0 32 32" width="64%" height="64%" fill="none" aria-hidden="true">
          <path
            d="M16 4.5L25.5 8.2V15.4C25.5 21.1 21.4 25.5 16 27.5C10.6 25.5 6.5 21.1 6.5 15.4V8.2L16 4.5Z"
            fill={accent}
            fillOpacity="0.18"
            stroke={accent}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M16 10.5L17.6 14.4L21.5 16L17.6 17.6L16 21.5L14.4 17.6L10.5 16L14.4 14.4L16 10.5Z"
            fill={accent}
          />
        </svg>
      )
    case 'infinity':
      return (
        <svg viewBox="0 0 32 32" width="68%" height="68%" fill="none" aria-hidden="true">
          <path
            d="M11.2 21C8.3 21 6 18.8 6 16C6 13.2 8.3 11 11.2 11C14.1 11 17.9 21 20.8 21C23.7 21 26 18.8 26 16C26 13.2 23.7 11 20.8 11C17.9 11 14.1 21 11.2 21Z"
            stroke={accent}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )
    default:
      return null
  }
}

interface AvatarBadgeProps {
  avatar?: string
  name?: string
  size?: number
}

export function AvatarBadge({ avatar, name, size = 26 }: AvatarBadgeProps) {
  const cleanName = (name ?? '').trim()
  const initial = cleanName ? cleanName.slice(0, 1).toUpperCase() : ''

  if (avatar && avatar.startsWith('data:image/')) {
    return (
      <img
        src={avatar}
        alt={cleanName ? `${cleanName} profile avatar` : 'Profile avatar'}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
          borderRadius: '50%',
        }}
      />
    )
  }

  const presetId = parsePresetAvatarId(avatar)
  if (presetId) {
    const preset = AVATAR_PRESETS.find((p) => p.id === presetId)
    if (preset) {
      return (
        <span
          style={{
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            background: preset.gradient,
          }}
        >
          {renderPresetArtwork(preset.id, preset.accent)}
        </span>
      )
    }
  }

  if (initial) {
    return (
      <span style={{ fontSize: `${Math.max(11, Math.round(size * 0.42))}px`, fontWeight: 600 }}>
        {initial}
      </span>
    )
  }

  return <User size={Math.max(13, Math.round(size * 0.5))} />
}
