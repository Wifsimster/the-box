import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { TooltipRoot, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface StatTileProps {
  icon: LucideIcon
  value: ReactNode
  label: ReactNode
  tone: 'warning' | 'primary' | 'success' | 'score-low'
  tooltipTitle: ReactNode
  tooltipBody?: ReactNode
  extra?: ReactNode
}

const TONE_CLASSES: Record<StatTileProps['tone'], { bubble: string; text: string }> = {
  warning: {
    bubble: 'bg-warning/10',
    text: 'text-warning',
  },
  primary: {
    bubble: 'bg-primary/10',
    text: 'text-primary',
  },
  success: {
    bubble: 'bg-success/10',
    text: 'text-success',
  },
  'score-low': {
    bubble: 'bg-score-low/10',
    text: 'text-score-low',
  },
}

export function StatTile({
  icon: Icon,
  value,
  label,
  tone,
  tooltipTitle,
  tooltipBody,
  extra,
}: StatTileProps) {
  const tones = TONE_CLASSES[tone]
  return (
    <TooltipRoot>
      <TooltipTrigger asChild>
        <div
          tabIndex={0}
          className="flex min-w-0 flex-col items-center gap-1 rounded-lg p-2 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className={cn('flex items-center justify-center size-9 rounded-full', tones.bubble)} aria-hidden="true">
            <Icon className={cn('size-5', tones.text)} />
          </div>
          <div className={cn('text-xl sm:text-2xl font-bold tabular-nums', tones.text)}>
            {value}
          </div>
          <div className="text-xs leading-tight text-muted-foreground">
            {label}
          </div>
          {extra}
        </div>
      </TooltipTrigger>
      <TooltipContent>
        <div className="text-center">
          <p className="font-semibold">{tooltipTitle}</p>
          {tooltipBody && (
            <div className="text-xs text-muted-foreground mt-1">{tooltipBody}</div>
          )}
        </div>
      </TooltipContent>
    </TooltipRoot>
  )
}
