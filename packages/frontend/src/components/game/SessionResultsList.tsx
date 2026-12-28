import { useTranslation } from 'react-i18next'
import { cn, formatDiscoveryTime } from '@/lib/utils'
import { formatPoints, scoreLines } from '@/lib/sessionResults'
import { GuessAttemptsList } from '@/components/game/GuessAttemptsList'
import type { GuessResult } from '@/types'

export function SessionResultsList({
  results,
  totalScreenshots,
}: {
  results: GuessResult[]
  totalScreenshots: number
}) {
  const { t } = useTranslation()

  if (results.length === 0 && totalScreenshots === 0) {
    return <p className="py-6 text-sm text-muted-foreground">{t('game.noResults')}</p>
  }

  return (
    <ol className="list-none divide-y divide-border">
      {results.map((result) => {
        const attempts = result.attempts ?? []
        const notFound = !result.isCorrect && result.userGuess === null && attempts.length === 0
        const lines = result.scoreBreakdown ? scoreLines(result.scoreBreakdown) : []
        return (
          <li key={result.position} className="flex min-w-0 items-start gap-3 py-3 first:pt-0 last:pb-0">
            {result.screenshot && (
              <img
                src={result.screenshot.thumbnailUrl || result.screenshot.imageUrl}
                alt={t('game.screenshotOf', { game: result.correctGame.name })}
                className={cn(
                  'h-10 w-16 shrink-0 rounded-sm bg-muted object-cover',
                  !result.isCorrect && 'grayscale',
                )}
                loading="lazy"
              />
            )}
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'break-words font-semibold leading-snug',
                  result.isCorrect ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {result.correctGame.name}
              </p>
              {notFound && <p className="text-sm text-muted-foreground">{t('game.notFound')}</p>}
              {attempts.length > 0 && <GuessAttemptsList attempts={attempts} />}
              {lines.length > 1 && (
                <ul
                  aria-label={t('game.breakdown.label')}
                  className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-muted-foreground"
                >
                  {lines.map((line) => (
                    <li key={line.key} className="whitespace-nowrap">
                      {t(`game.breakdown.${line.key}`)}{' '}
                      <span className={cn('tabular-nums', line.points < 0 && 'text-score-low')}>
                        {formatPoints(line.points)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {result.isCorrect && result.timeTakenMs > 0 && (
              <span
                className="shrink-0 pt-0.5 text-sm tabular-nums text-muted-foreground"
                aria-label={t('game.discoveryTime', { time: formatDiscoveryTime(result.timeTakenMs) })}
                role="img"
              >
                {formatDiscoveryTime(result.timeTakenMs)}
              </span>
            )}
            <span
              className={cn(
                'w-12 shrink-0 text-right font-semibold tabular-nums',
                result.scoreEarned > 0 ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {result.scoreEarned > 0 ? `+${result.scoreEarned}` : result.scoreEarned}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
