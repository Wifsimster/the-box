import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { TooltipRoot, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'

interface StatTileProps {
  icon: LucideIcon
  value: ReactNode
  label: ReactNode
  tooltipTitle: ReactNode
  tooltipBody?: ReactNode
  extra?: ReactNode
}

export function StatTile({
  icon: Icon,
  value,
  label,
  tooltipTitle,
  tooltipBody,
  extra,
}: StatTileProps) {
  return (
    <TooltipRoot>
      <TooltipTrigger asChild>
        <div
          tabIndex={0}
          className="flex min-w-0 flex-col items-center gap-1 rounded-lg p-2 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
          <div className="text-xl font-semibold tabular-nums sm:text-2xl">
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
