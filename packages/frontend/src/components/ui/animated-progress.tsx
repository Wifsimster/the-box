import { m } from 'framer-motion'
import { cn } from '@/lib/utils'

interface AnimatedProgressProps {
  value: number
  max?: number
  variant?: 'default' | 'success' | 'warning' | 'error'
  animated?: boolean
  showValue?: boolean
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const variantColors = {
  default: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  error: 'bg-error',
}

const sizeClasses = {
  sm: 'h-1',
  md: 'h-2',
  lg: 'h-3',
}

export function AnimatedProgress({
  value,
  max = 100,
  variant = 'default',
  animated = true,
  showValue = false,
  size = 'md',
  className,
}: AnimatedProgressProps) {
  const percentage = Math.min(Math.max((value / max) * 100, 0), 100)

  return (
    <div className={cn('w-full', className)}>
      <div
        className={cn(
          'relative w-full bg-muted rounded-full overflow-hidden',
          sizeClasses[size]
        )}
      >
        <m.div
          className={cn(
            'h-full rounded-full',
            variantColors[variant]
          )}
          initial={animated ? { width: 0 } : false}
          animate={{ width: `${percentage}%` }}
          transition={{
            duration: animated ? 0.8 : 0,
            ease: [0.4, 0, 0.2, 1],
          }}
        />
      </div>
      {showValue && (
        <div className="flex justify-end mt-1">
          <m.span
            className="text-xs text-muted-foreground tabular-nums"
            initial={animated ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
          >
            {Math.round(percentage)}%
          </m.span>
        </div>
      )}
    </div>
  )
}
