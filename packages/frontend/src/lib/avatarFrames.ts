import type { AvatarFrame, AvatarFrameKind } from '@the-box/types'

type Translate = (key: string, options: { month: string }) => string

const FRAME_KINDS: Record<string, AvatarFrameKind> = {
  frame_top100: 'top100',
  geogamers_season_frame: 'geogamers',
}

export function parseAvatarFrameKey(itemKey: string): AvatarFrame | null {
  const match = /^(frame_top100|geogamers_season_frame)_(\d{4})_(0[1-9]|1[0-2])$/.exec(itemKey)
  if (!match) return null
  return { kind: FRAME_KINDS[match[1]], year: Number(match[2]), month: Number(match[3]) }
}

function monthLabel({ year, month }: AvatarFrame, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)))
}

export function avatarFrameLabel(itemKey: string, t: Translate, locale: string): string | null {
  const frame = parseAvatarFrameKey(itemKey)
  return frame ? t(`cosmetics.frames.${frame.kind}`, { month: monthLabel(frame, locale) }) : null
}

export function sortFramesNewestFirst(itemKeys: string[]): string[] {
  const rank = (itemKey: string): number => {
    const frame = parseAvatarFrameKey(itemKey)
    return frame ? frame.year * 12 + frame.month : 0
  }
  return [...itemKeys].sort((a, b) => rank(b) - rank(a) || a.localeCompare(b))
}
