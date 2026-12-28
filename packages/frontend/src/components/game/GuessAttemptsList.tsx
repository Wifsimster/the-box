import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import type { GuessAttempt } from '@the-box/types'

interface GuessAttemptsListProps {
  attempts: GuessAttempt[]
  compact?: boolean
}

export function GuessAttemptsList({ attempts, compact = false }: GuessAttemptsListProps) {
  const { t } = useTranslation()

  if (!attempts || attempts.length === 0) {
    return null
  }

  const seenGuesses = new Map<string, number>()

  return (
    <p className={cn('mt-0.5 flex flex-wrap gap-x-2', compact ? 'text-xs' : 'text-sm')}>
      <span className="text-muted-foreground">{t('game.attempts.label')}:</span>
      {attempts.map((attempt) => {
        const display = attempt.guess?.trim() || '—'
        const occurrence = (seenGuesses.get(display) ?? 0) + 1
        seenGuesses.set(display, occurrence)
        return attempt.isCorrect ? (
          <span key={`${display}__ok__${occurrence}`} className="min-w-0 break-words text-success">
            {display}
          </span>
        ) : (
          <s key={`${display}__no__${occurrence}`} className="min-w-0 break-words text-muted-foreground decoration-error">
            {display}
          </s>
        )
      })}
    </p>
  )
}
