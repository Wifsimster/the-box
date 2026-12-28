import { useTranslation } from 'react-i18next'
import { m } from 'framer-motion'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock, Trophy, Home, History, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useLocalizedPath } from '@/hooks/useLocalizedPath'

interface TimeRemaining {
  hours: number
  minutes: number
  seconds: number
}

export function GameErrorState({
  error,
  timeRemaining,
  hasSession,
}: {
  error: string
  timeRemaining: TimeRemaining
  hasSession: boolean
}) {
  const { t } = useTranslation()
  const { localizedPath } = useLocalizedPath()
  const isAlreadyCompleted = error.includes(t('game.alreadyCompleted'))

  return (
    <m.div
      key="error"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex flex-col items-center size-full overflow-y-auto px-4 py-6 sm:px-6"
    >
      {isAlreadyCompleted ? (
        <m.div
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="relative w-full max-w-md m-auto"
        >
          <Card className="relative bg-card p-(--card-padding) sm:p-8">
            <div className="flex flex-col items-center text-center">
              <CheckCircle2 className="mb-4 size-8 text-success" aria-hidden="true" />

              <h1 className="text-xl sm:text-2xl font-bold text-foreground mb-2">
                {t('home.todayCompleted')}
              </h1>
              <p className="text-sm sm:text-base text-muted-foreground mb-5 max-w-sm">
                {t('home.comeBackTomorrow')}
              </p>

              <div
                role="timer"
                aria-label={`${t('home.nextDailyIn')} ${String(timeRemaining.hours).padStart(2, '0')}:${String(timeRemaining.minutes).padStart(2, '0')}:${String(timeRemaining.seconds).padStart(2, '0')}`}
                className="w-full flex items-center justify-center gap-2 sm:gap-3 px-4 py-3 rounded-xl bg-background/60 border border-border mb-6"
              >
                <Clock className="size-4 sm:size-5 text-muted-foreground" aria-hidden="true" />
                <span className="text-xs sm:text-sm text-muted-foreground">
                  {t('home.nextDailyIn')}
                </span>
                <span className="font-semibold text-foreground text-sm sm:text-base tabular-nums">
                  {String(timeRemaining.hours).padStart(2, '0')}:
                  {String(timeRemaining.minutes).padStart(2, '0')}:
                  {String(timeRemaining.seconds).padStart(2, '0')}
                </span>
              </div>

              <div className="flex flex-col gap-2 sm:gap-3 w-full">
                <Button size="lg" asChild className="w-full">
                  <Link to={localizedPath('/results')}>
                    <Trophy className="size-4" aria-hidden="true" />
                    {t('game.completionChoice.seeResults')}
                  </Link>
                </Button>
                <div className={`grid gap-2 sm:gap-3 w-full ${hasSession ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <Button variant="outline" asChild className="flex-1">
                    <Link to={localizedPath('/')}>
                      <Home className="size-4" aria-hidden="true" />
                      {t('common.home')}
                    </Link>
                  </Button>
                  {hasSession && (
                    <Button variant="outline" asChild className="flex-1">
                      <Link to={localizedPath('/history')}>
                        <History className="size-4" aria-hidden="true" />
                        {t('common.history')}
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </Card>
        </m.div>
      ) : (
        <div role="alert" className="m-auto flex w-full max-w-md flex-col items-center gap-4 text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-error/10 text-error" aria-hidden="true">
            <AlertTriangle className="size-7" />
          </div>
          <p className="text-sm sm:text-base text-foreground">{error}</p>
          <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:gap-3">
            <Button variant="outline" asChild className="w-full sm:w-auto">
              <Link to={localizedPath('/')}>
                <Home className="size-4" aria-hidden="true" />
                {t('common.home')}
              </Link>
            </Button>
            <Button
              size="lg"
              className="w-full sm:w-auto"
              onClick={() => window.location.reload()}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              {t('common.retry')}
            </Button>
          </div>
        </div>
      )}
    </m.div>
  )
}
