import { useId } from 'react'
import { cn } from '@/lib/utils'

interface BoxMarkProps {
  open?: boolean
  className?: string
}

const BODY_LEFT = '82,216 244,297 244,452 82,371'
const BODY_RIGHT = '430,216 268,297 268,452 430,371'
const LID_LEFT = '56,152 244,246 244,272 56,178'
const LID_RIGHT = '456,152 268,246 268,272 456,178'
const LID_TOP = '256,40 450,137 256,234 62,137'
const OPENING = '76,206 256,116 436,206 256,296'

export function BoxMark({ open = false, className }: BoxMarkProps) {
  const id = useId()
  const paint = (face: string) => ({
    fill: `url(#${id}${face})`,
    stroke: `url(#${id}${face})`,
    strokeWidth: 12,
    strokeLinejoin: 'round' as const,
  })

  return (
    <svg
      viewBox="0 0 512 512"
      aria-hidden="true"
      focusable="false"
      data-open={open}
      className={cn('box-mark', className)}
    >
      <defs>
        <linearGradient id={`${id}top`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--brand-purple-light)" />
          <stop offset="1" stopColor="var(--brand-pink-light)" />
        </linearGradient>
        <linearGradient id={`${id}left`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--brand-purple)" />
          <stop offset="1" stopColor="var(--brand-purple-dark)" />
        </linearGradient>
        <linearGradient id={`${id}right`} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--brand-pink)" />
          <stop offset="1" stopColor="var(--brand-pink-dark)" />
        </linearGradient>
        <linearGradient id={`${id}light`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="var(--brand-purple-light)" />
          <stop offset="1" stopColor="var(--on-scrim)" />
        </linearGradient>
      </defs>
      <polygon points={BODY_LEFT} {...paint('left')} />
      <polygon points={BODY_RIGHT} {...paint('right')} />
      <polygon className="box-mark-light" points={OPENING} fill={`url(#${id}light)`} />
      <g className="box-mark-lid">
        <g className="box-mark-lid-float">
          <polygon points={LID_LEFT} {...paint('left')} />
          <polygon points={LID_RIGHT} {...paint('right')} />
          <polygon points={LID_TOP} {...paint('top')} />
        </g>
      </g>
    </svg>
  )
}
