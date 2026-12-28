import { m } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { Flame, Info, Play, WifiOff } from 'lucide-react'
import { BoxMark } from '@/components/layout/BoxMark'
import { Button } from '@/components/ui/button'
import { useReducedMotionSafe } from '@/hooks/useReducedMotionSafe'

const TODAY_PREVIEW_IMAGE = '/api/game/preview/image'

interface TodayStartProps {
  date: string
  totalScreenshots: number
  isAuthenticated: boolean
  isOnline: boolean
  isStarting: boolean
  isCatchUp?: boolean
  streak?: number | null
  onStart: () => void
}

export function TodayStart({
  date,
  totalScreenshots,
  isAuthenticated,
  isOnline,
  isStarting,
  isCatchUp = false,
  streak = null,
  onStart,
}: TodayStartProps) {
  const { t, i18n } = useTranslation()
  const reducedMotion = useReducedMotionSafe()

  const formattedDate = new Date(`${date}T00:00:00Z`).toLocaleDateString(i18n.language, {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
  const showPreview = !isCatchUp

  let hint = isAuthenticated ? t('today.startHint') : t('today.guestHint')
  if (isCatchUp) hint = t('game.catchUpNotice')

  return (
    <m.section
      aria-labelledby="today-title"
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reducedMotion ? undefined : { opacity: 0 }}
      className="flex size-full flex-col items-center justify-start sm:justify-center overflow-y-auto px-4 py-6"
    >
      <div className="flex w-full max-w-xl flex-col gap-4 sm:gap-5">
        <div className="space-y-1">
          <h1 id="today-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {t('today.boxOf', { date: formattedDate })}
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            {t('today.rules', { count: totalScreenshots })}
          </p>
        </div>

        <div
          data-testid="today-box-preview"
          aria-hidden="true"
          className="group relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-muted"
        >
          {showPreview && (
            <img
              src={TODAY_PREVIEW_IMAGE}
              alt=""
              data-keep-blur
              decoding="async"
              width={1280}
              height={720}
              className="size-full scale-110 object-cover blur-xl transition-[filter,transform] duration-(--duration-slow) ease-out group-hover:scale-105 group-hover:blur-md"
            />
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-background/30 transition-colors duration-(--duration-slow) ease-out group-hover:bg-background/15">
            <BoxMark open className="size-20 drop-shadow-lg sm:size-24" />
          </span>
        </div>

        {streak !== null && streak > 0 && (
          <p className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Flame className="size-4 text-muted-foreground" aria-hidden="true" />
            {t('today.streak', { count: streak })}
          </p>
        )}

        <Button
          size="xl"
          data-testid="today-open-box"
          onClick={onStart}
          disabled={!isOnline || isStarting}
          aria-busy={isStarting}
          className="w-full"
        >
          <Play className="size-5" aria-hidden="true" />
          {isCatchUp ? t('today.openCatchUp') : t('home.playToday')}
        </Button>

        {!isOnline ? (
          <p role="status" className="flex items-center gap-2 text-sm text-warning">
            <WifiOff className="size-4 shrink-0" aria-hidden="true" />
            {t('home.offlineHint')}
          </p>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            {isCatchUp && <Info className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
            {hint}
          </p>
        )}
      </div>
    </m.section>
  )
}
