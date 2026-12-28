import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { m } from 'framer-motion'
import { Badge } from '@/components/ui/badge'
import { PercentileBanner } from '@/components/game/PercentileBanner'
import { ShareCard } from '@/components/game/ShareCard'
import { SessionResultsList } from '@/components/game/SessionResultsList'
import { countCorrect, computeAccuracy } from '@/lib/sessionResults'
import { displayableStanding } from '@/lib/standing'
import { cn, formatDiscoveryTime } from '@/lib/utils'
import type { GuessResult } from '@/types'

export interface SessionDetailsProps {
  results: GuessResult[]
  totalScore: number
  totalScreenshots: number
  challengeDate?: string
  isPersonalBest?: boolean

  heroTitle: string
  zeroScore?: { title: string; subtitle: string }

  percentile?: number | null
  rank?: number | null
  totalPlayers?: number | null
  isLoadingPercentile?: boolean
  playerName?: string

  shareEnabled?: boolean

  actions?: ReactNode

  density?: 'comfortable' | 'compact'
  reducedMotion?: boolean
}

export function SessionDetails({
  results,
  totalScore,
  totalScreenshots,
  challengeDate,
  isPersonalBest = false,
  heroTitle,
  zeroScore,
  percentile: rawPercentile = null,
  rank: rawRank = null,
  totalPlayers: rawTotalPlayers = null,
  isLoadingPercentile = false,
  playerName,
  shareEnabled = false,
  actions,
  density = 'comfortable',
  reducedMotion = false,
}: SessionDetailsProps) {
  const { t } = useTranslation()
  const { percentile, rank, totalPlayers } = displayableStanding({
    percentile: rawPercentile,
    rank: rawRank,
    totalPlayers: rawTotalPlayers,
  })
  const correctAnswers = countCorrect(results)
  const accuracy = computeAccuracy(correctAnswers, totalScreenshots)
  const isZero = totalScore === 0
  const showZeroState = isZero && Boolean(zeroScore)

  const timed = results.filter(r => r.isCorrect && r.timeTakenMs > 0)
  const averageTimeMs = timed.length
    ? Math.round(timed.reduce((sum, r) => sum + r.timeTakenMs, 0) / timed.length)
    : null

  const reveal = reducedMotion ? false : { opacity: 0 }

  return (
    <div className="@container min-w-0">
      <div className="grid min-w-0 gap-6 @2xl:grid-cols-[17rem_minmax(0,1fr)] @2xl:gap-0">
        <m.div
          initial={reveal}
          animate={{ opacity: 1 }}
          transition={{ duration: reducedMotion ? 0 : 0.3 }}
          className="flex min-w-0 flex-col gap-5 @2xl:border-r @2xl:border-border @2xl:pr-6"
        >
          <div>
            {showZeroState ? (
              <>
                <h1 className="text-2xl font-semibold text-foreground">{zeroScore!.title}</h1>
                <p className="mt-1 text-sm text-muted-foreground">{zeroScore!.subtitle}</p>
                <p className="mt-3 text-sm text-muted-foreground">{heroTitle}</p>
              </>
            ) : (
              <h1 className="text-base font-medium text-muted-foreground">{heroTitle}</h1>
            )}

            <p
              className={cn(
                'mt-1 font-semibold leading-none tracking-tight tabular-nums',
                density === 'compact' ? 'text-6xl' : 'text-6xl sm:text-7xl',
                isZero ? 'text-muted-foreground' : 'text-foreground',
              )}
            >
              <span className="sr-only">{totalScore} pts</span>
              <span aria-hidden="true">
                {totalScore}
                <span className="ml-1.5 text-lg font-medium tracking-normal text-muted-foreground">pts</span>
              </span>
            </p>
            {isPersonalBest && !showZeroState && (
              <Badge variant="success" className="mt-3">{t('history.personalBest')}</Badge>
            )}
          </div>

          <dl className="flex flex-wrap gap-x-6 gap-y-3 text-sm @2xl:flex-col">
            <Stat label={t('game.correctAnswers')} value={`${correctAnswers}/${totalScreenshots}`} />
            <Stat label={t('game.accuracy')} value={`${accuracy}%`} />
            {averageTimeMs !== null && (
              <Stat label={t('game.averageTime')} value={formatDiscoveryTime(averageTimeMs)} />
            )}
          </dl>

          <PercentileBanner
            percentile={percentile}
            rank={rank}
            totalPlayers={totalPlayers}
            isLoading={isLoadingPercentile}
            playerName={playerName}
          />

          {(shareEnabled || actions) && (
            <div className="flex flex-col gap-3">
              {shareEnabled && (
                <ShareCard
                  score={totalScore}
                  correctAnswers={correctAnswers}
                  totalScreenshots={totalScreenshots}
                  percentile={percentile ?? undefined}
                  rank={rank ?? undefined}
                  totalPlayers={totalPlayers ?? undefined}
                  challengeDate={challengeDate || undefined}
                  guessResults={results}
                />
              )}
              {actions}
            </div>
          )}
        </m.div>

        <section className="min-w-0 @2xl:pl-6">
          <h2 className="sr-only">{t('game.resultsSummary')}</h2>
          <SessionResultsList results={results} totalScreenshots={totalScreenshots} />
        </section>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 @2xl:flex-row @2xl:items-baseline @2xl:justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  )
}
