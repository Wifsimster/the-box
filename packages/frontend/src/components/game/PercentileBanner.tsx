import { useTranslation } from 'react-i18next'
import { Skeleton } from '@/components/ui/skeleton'

interface PercentileBannerProps {
  percentile: number | null
  rank: number | null
  totalPlayers: number | null
  isLoading?: boolean
  playerName?: string
}

export function PercentileBanner({
  percentile,
  rank,
  totalPlayers,
  isLoading = false,
  playerName,
}: PercentileBannerProps) {
  const { t } = useTranslation()

  if (isLoading) {
    return (
      <div aria-busy="true" className="space-y-2 border-t border-border pt-4">
        <span className="sr-only">{t('common.loading')}</span>
        <Skeleton className="h-5 w-48 max-w-full" />
        <Skeleton className="h-4 w-36 max-w-full" />
      </div>
    )
  }

  if (percentile === null || totalPlayers === null || totalPlayers === 0) {
    return null
  }

  const topPercent = Math.max(1, percentile)
  let headline = t('game.results.percentileTop', { percent: topPercent })
  if (rank === 1) {
    headline = playerName
      ? t('game.results.percentileFirstOther', { name: playerName })
      : t('game.results.percentileFirst')
  } else if (playerName) {
    headline = t('game.results.percentileTopOther', { name: playerName, percent: topPercent })
  }

  return (
    <div role="status" className="border-t border-border pt-4 text-sm">
      <p className="font-semibold text-foreground">{headline}</p>
      {rank !== null && (
        <p className="mt-0.5 text-muted-foreground">
          {t('game.results.rankOf', { rank, total: totalPlayers })}
        </p>
      )}
    </div>
  )
}
