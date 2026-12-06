export interface AvatarPreset {
  id: string
  label: string
  motto: string
  gradient: string
  accent: string
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'northstar',
    label: 'North Star',
    motto: 'Guided daily by your highest purpose.',
    gradient: 'linear-gradient(135deg, #1b2440 0%, #0d1222 100%)',
    accent: '#93c5fd',
  },
  {
    id: 'summit',
    label: 'Summit',
    motto: 'Disciplined climb past yesterday’s ceiling.',
    gradient: 'linear-gradient(135deg, #132a24 0%, #0b1614 100%)',
    accent: '#6ee7b7',
  },
  {
    id: 'crown',
    label: 'Sovereign',
    motto: 'Total ownership of standards, habits & legacy.',
    gradient: 'linear-gradient(135deg, #2d2412 0%, #14110b 100%)',
    accent: '#fcd34d',
  },
  {
    id: 'phoenix',
    label: 'Ascend',
    motto: 'Rise stronger and sharper after every test.',
    gradient: 'linear-gradient(135deg, #2d1c17 0%, #130e14 100%)',
    accent: '#fdba74',
  },
  {
    id: 'reactor',
    label: 'JARVIS Core',
    motto: 'Precision, clarity & calm execution.',
    gradient: 'linear-gradient(135deg, #1a2436 0%, #0c101b 100%)',
    accent: '#7dd3fc',
  },
  {
    id: 'flame',
    label: 'Relentless',
    motto: 'Keep the inner fire lit when no one is watching.',
    gradient: 'linear-gradient(135deg, #31191a 0%, #160d10 100%)',
    accent: '#fca5a5',
  },
  {
    id: 'shield',
    label: 'Sentinel',
    motto: 'Guard your time, energy & non-negotiables.',
    gradient: 'linear-gradient(135deg, #232334 0%, #11111a 100%)',
    accent: '#c4b5fd',
  },
  {
    id: 'infinity',
    label: 'Compound',
    motto: 'Small wins stacked relentlessly over the long game.',
    gradient: 'linear-gradient(135deg, #12292d 0%, #0a1418 100%)',
    accent: '#5eead4',
  },
]

export function parsePresetAvatarId(avatar?: string): string | null {
  if (!avatar || !avatar.startsWith('preset:')) return null
  const id = avatar.slice('preset:'.length)
  return AVATAR_PRESETS.some((p) => p.id === id) ? id : null
}
