import type { ComponentType } from 'react'
import { m } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { Clock, Zap, Target } from 'lucide-react'
import type { GuessScoreItems } from '@the-box/types'
import { cn } from '@/lib/utils'
import { formatPoints, scoreLines } from '@/lib/sessionResults'

interface SpeedFeedback {
  key: string
  icon: ComponentType<{ className?: string }>
  color: string
}

function getSpeedFeedback(isCorrect: boolean, timeTakenSeconds: number): SpeedFeedback | null {
  if (!isCorrect) return null
  if (timeTakenSeconds <= 5) return { key: 'lightning', icon: Zap, color: 'text-score-high' }
  if (timeTakenSeconds <= 15) return { key: 'fast', icon: Clock, color: 'text-score-mid' }
  return { key: 'good', icon: Target, color: 'text-neon-blue' }
}

interface ResultScoreDisplayProps {
  isCorrect: boolean
  scoreEarned: number
  scorePercentage: number
  timeTakenSeconds: number
  timeDisplay: string
  scoreBreakdown?: GuessScoreItems
  matchPrecision?: 'exact' | 'partial'
}

export function ResultScoreDisplay({
  isCorrect,
  scoreEarned,
  scorePercentage,
  timeTakenSeconds,
  timeDisplay,
  scoreBreakdown,
  matchPrecision,
}: ResultScoreDisplayProps) {
  const { t } = useTranslation()
  const speedFeedback = getSpeedFeedback(isCorrect, timeTakenSeconds)
  const isPartial = matchPrecision === 'partial'
  const lines = scoreBreakdown ? scoreLines(scoreBreakdown) : []

  const scoreColor = cn(
    "text-4xl sm:text-5xl font-black tabular-nums",
    scorePercentage >= 80
      ? "text-score-high"
      : scorePercentage >= 50
        ? "text-score-mid"
        : "text-score-low"
  )

  return (
    <m.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.45 }}
      className="text-center mb-4 sm:mb-6"
    >
      <div className="flex items-center justify-center gap-2">
        <span className={isCorrect ? scoreColor : cn(scoreColor, 'text-muted-foreground')}>
          +{scoreEarned}
        </span>
        <span className="text-lg text-muted-foreground font-medium">pts</span>
      </div>

      {isPartial && isCorrect && (
        <m.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="mt-2 text-score-mid text-sm font-medium"
        >
          {t('game.partialMatchHint')}
        </m.div>
      )}

      {isCorrect && lines.length > 1 && (
        <m.dl
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.55 }}
          aria-label={t('game.breakdown.label')}
          className="mx-auto mt-3 max-w-56 space-y-1 text-sm"
        >
          {lines.map((line) => (
            <div key={line.key} className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t(`game.breakdown.${line.key}`)}</dt>
              <dd className={cn('font-medium tabular-nums', line.points < 0 && 'text-score-low')}>
                {formatPoints(line.points)}
              </dd>
            </div>
          ))}
        </m.dl>
      )}

      {isCorrect && speedFeedback && (
        <m.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.6 }}
          className={cn("flex items-center justify-center gap-1.5 mt-2 text-sm", speedFeedback.color)}
        >
          <speedFeedback.icon className="size-4" aria-hidden="true" />
          <span>{t(`game.speed.${speedFeedback.key}`)}</span>
          <span className="text-muted-foreground">• {timeDisplay}</span>
        </m.div>
      )}
    </m.div>
  )
}
