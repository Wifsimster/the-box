import { useTranslation } from 'react-i18next'
import type { GuessScoreItems } from '@the-box/types'
import { cn } from '@/lib/utils'
import { formatPoints, scoreLines } from '@/lib/sessionResults'

function speedFeedbackKey(timeTakenSeconds: number): 'lightning' | 'fast' | 'good' {
  if (timeTakenSeconds <= 5) return 'lightning'
  if (timeTakenSeconds <= 15) return 'fast'
  return 'good'
}

interface ResultScoreDisplayProps {
  isCorrect: boolean
  scoreEarned: number
  timeTakenSeconds: number
  timeDisplay: string
  scoreBreakdown?: GuessScoreItems
  matchPrecision?: 'exact' | 'partial'
}

export function ResultScoreDisplay({
  isCorrect,
  scoreEarned,
  timeTakenSeconds,
  timeDisplay,
  scoreBreakdown,
  matchPrecision,
}: ResultScoreDisplayProps) {
  const { t } = useTranslation()
  const speedKey = isCorrect ? speedFeedbackKey(timeTakenSeconds) : null
  const lines = scoreBreakdown ? scoreLines(scoreBreakdown) : []

  return (
    <div className="mb-5 border-t border-border pt-4">
      <div className="flex items-baseline justify-between gap-4">
        <p
          className={cn(
            'text-5xl font-semibold leading-none tracking-tight tabular-nums',
            !isCorrect && 'text-muted-foreground',
          )}
        >
          {scoreEarned > 0 ? `+${scoreEarned}` : scoreEarned}
          <span className="ml-1.5 text-base font-medium tracking-normal text-muted-foreground">pts</span>
        </p>
        {speedKey && (
          <p className="text-right text-sm text-muted-foreground">
            {t(`game.speed.${speedKey}`)} · <span className="tabular-nums">{timeDisplay}</span>
          </p>
        )}
      </div>

      {isCorrect && matchPrecision === 'partial' && (
        <p className="mt-2 text-sm text-score-mid">{t('game.partialMatchHint')}</p>
      )}

      {isCorrect && lines.length > 1 && (
        <dl aria-label={t('game.breakdown.label')} className="mt-4 divide-y divide-border text-sm">
          {lines.map((line) => (
            <div key={line.key} className="flex justify-between gap-4 py-1.5">
              <dt className="text-muted-foreground">{t(`game.breakdown.${line.key}`)}</dt>
              <dd className={cn('font-medium tabular-nums', line.points < 0 && 'text-score-low')}>
                {formatPoints(line.points)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
