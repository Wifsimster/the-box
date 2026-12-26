import type { ReactNode } from 'react'
import { parseAvatarFrameKey } from '@/lib/avatarFrames'

interface AvatarFrameProps {
  itemKey: string | null | undefined
  children: ReactNode
}

export function AvatarFrame({ itemKey, children }: AvatarFrameProps) {
  const frame = itemKey ? parseAvatarFrameKey(itemKey) : null
  if (!frame) return children
  return (
    <span className="avatar-frame" data-frame={frame.kind}>
      {children}
    </span>
  )
}
