import { useTranslation } from 'react-i18next'
import { m } from 'framer-motion'
import { CaseSensitive, Gift, Loader2, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLetterReveal } from '@/hooks/useLetterReveal'
import { useReducedMotionSafe } from '@/hooks/useReducedMotionSafe'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

function vibrate(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern)
    } catch {
    }
  }
}

const DESCRIPTION_ID = 'letter-reveal-description'

export function LetterRevealBar() {
  const { t } = useTranslation()
  const prefersReducedMotion = useReducedMotionSafe()
  const {
    status,
    letterState,
    isRevealing,
    isRankedDaily,
    inventoryCount,
    lastRevealedLetter,
    reveal,
  } = useLetterReveal()

  if (status === 'hidden' || !letterState) return null

  const nextPenaltyPct = letterState.nextPenaltyPct ?? 0
  const useInventoryPath = status === 'ready' && isRankedDaily && inventoryCount > 0

  const description =
    status === 'locked'
      ? t('game.hints.lockedTooltip')
      : status === 'cap-reached'
        ? t('game.hints.letterCapReached')
        : status === 'no-inventory'
          ? t('game.hints.letterNoInventory')
          : useInventoryPath
            ? t('game.hints.letterTooltipItem', {
                count: inventoryCount,
                penalty: nextPenaltyPct,
              })
            : t('game.hints.letterTooltip', { penalty: nextPenaltyPct })

  const handleClick = () => {
    if (status === 'locked') {
      toast.info(t('game.hints.lockedTooltip'))
      vibrate(10)
      return
    }
    if (status === 'no-inventory') {
      toast.info(t('game.hints.letterNoInventory'))
      return
    }
    if (status === 'ready' && !isRevealing) {
      void reveal()
    }
  }

  const buttonLabel =
    status === 'locked'
      ? t('game.hints.letterLockedShort')
      : status === 'no-inventory'
        ? t('game.hints.letterNoInventoryShort')
        : useInventoryPath
          ? t('game.hints.letterButtonWithCount', { count: inventoryCount })
          : t('game.hints.letterButtonWithPenalty', { penalty: nextPenaltyPct })

  const ButtonIcon =
    status === 'locked' ? Lock : status === 'no-inventory' ? Gift : CaseSensitive

  return (
    <div
      role="group"
      aria-label={t('game.hints.letterMaskAria', {
        revealed: letterState.lettersRevealed,
      })}
      className="flex items-center gap-2 h-11 pl-3 sm:pl-4 pr-1 sm:pr-1.5 border-b border-primary/20"
    >
      <div
        data-testid="masked-title"
        className="flex-1 min-w-0 overflow-x-auto whitespace-nowrap font-mono tracking-wide select-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {letterState.maskedTitle === '' ? (
          <span aria-hidden="true" className="text-sm text-muted-foreground italic tracking-normal sm:text-base sm:tracking-wide">
            {t('game.hints.maskHiddenPlaceholder')}
          </span>
        ) : (
          <span aria-hidden="true">
            {letterState.maskedTitle.split('').map((char, i) => (
              <m.span
                key={`${i}-${char}`}
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { scale: 1.4, opacity: 0 }
                }
                animate={
                  prefersReducedMotion ? { opacity: 1 } : { scale: 1, opacity: 1 }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0.3 }
                    : { duration: 0.3, type: 'spring', bounce: 0.4 }
                }
                className={cn(
                  'inline-block',
                  char === '_'
                    ? 'text-muted-foreground'
                    : 'text-primary font-semibold'
                )}
              >
                {char === ' ' ? ' ' : char}
              </m.span>
            ))}
          </span>
        )}
      </div>

      {letterState.penaltyPct > 0 && (
        <span
          data-testid="letter-penalty-badge"
          className="shrink-0 text-xs font-medium tabular-nums text-error"
        >
          <span className="sr-only">
            {t('game.hints.letterPenaltyCurrent', { penalty: letterState.penaltyPct })}
          </span>
          <span aria-hidden="true">-{letterState.penaltyPct}%</span>
        </span>
      )}

      {status !== 'cap-reached' && (
        <Button
          data-testid="letter-reveal-button"
          variant={useInventoryPath ? 'hintFree' : 'outline'}
          size="sm"
          onClick={handleClick}
          onPointerDown={(e) => e.preventDefault()}
          aria-disabled={status !== 'ready' || isRevealing}
          aria-describedby={DESCRIPTION_ID}
          className={cn(
            "relative shrink-0 h-9 px-2.5 sm:px-3 touch-manipulation transition-all duration-(--duration-normal) pointer-coarse:after:absolute pointer-coarse:after:-inset-y-1 pointer-coarse:after:inset-x-0 pointer-coarse:after:content-['']",
            (status === 'locked' || status === 'no-inventory') &&
              'text-muted-foreground border-border/60'
          )}
        >
          {isRevealing ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <ButtonIcon className="size-4" aria-hidden="true" />
          )}
          {buttonLabel}
        </Button>
      )}

      <span id={DESCRIPTION_ID} className="sr-only">
        {description}
      </span>

      <div aria-live="polite" className="sr-only">
        {lastRevealedLetter &&
          t('game.hints.letterRevealAnnounce', {
            letter: lastRevealedLetter,
            revealed: letterState.lettersRevealed,
            max: letterState.maxLetters,
          })}
      </div>
    </div>
  )
}
