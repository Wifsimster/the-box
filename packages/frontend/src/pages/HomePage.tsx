import { useTranslation } from 'react-i18next'
import { m, type MotionProps } from 'framer-motion'
import { useEffect, useReducer, useState, useMemo } from 'react'
import { useLocalizedPath } from '@/hooks/useLocalizedPath'
import { useOnline } from '@/hooks/useOnline'
import { useSession } from '@/lib/auth-client'
import { gameApi } from '@/lib/api/game'
import { useNextDailyCountdown } from '@/hooks/useNextDailyCountdown'
import { BoxMark } from '@/components/layout/BoxMark'
import { WelcomeModal } from '@/components/onboarding/WelcomeModal'
import { StreakRiskBanner } from '@/components/daily-login/StreakRiskBanner'
import { HomeAchievementTeaser } from '@/components/home/HomeAchievementTeaser'
import { HomeDailyCta } from '@/components/home/HomeDailyCta'
import { HomeModesShowcase } from '@/components/home/HomeModesShowcase'
import { HomePremiumTeaser } from '@/components/home/HomePremiumTeaser'
import { HomeSocialProof } from '@/components/home/HomeSocialProof'
import { useBillingStore } from '@/stores/billingStore'
import { useReducedMotionSafe } from '@/hooks/useReducedMotionSafe'

interface YesterdayChallenge {
  challengeId: number
  date: string
  hasPlayed: boolean
  isCompleted?: boolean
}

interface DailyStatusState {
  isTodayCompleted: boolean
  todayScore: number
  screenshotsFound: number
  isLoading: boolean
  yesterdayChallenge: YesterdayChallenge | null
  previewAvailable: boolean
}

type DailyStatusAction =
  | {
      type: 'todayLoaded'
      isCompleted: boolean
      totalScore: number
      screenshotsFound: number
      yesterdayChallenge: YesterdayChallenge | null
    }
  | { type: 'loadingDone' }
  | { type: 'previewAvailable'; available: boolean }

const initialDailyStatus: DailyStatusState = {
  isTodayCompleted: false,
  todayScore: 0,
  screenshotsFound: 0,
  isLoading: true,
  yesterdayChallenge: null,
  previewAvailable: false,
}

function dailyStatusReducer(
  state: DailyStatusState,
  action: DailyStatusAction,
): DailyStatusState {
  switch (action.type) {
    case 'todayLoaded':
      return {
        ...state,
        isTodayCompleted: action.isCompleted,
        todayScore: action.totalScore,
        screenshotsFound: action.screenshotsFound,
        yesterdayChallenge: action.yesterdayChallenge,
        isLoading: false,
      }
    case 'loadingDone':
      return { ...state, isLoading: false }
    case 'previewAvailable':
      return { ...state, previewAvailable: action.available }
    default:
      return state
  }
}

export default function HomePage() {
  const { t, i18n } = useTranslation()
  const { localizedPath } = useLocalizedPath()
  const { data: session } = useSession()
  const [dailyStatus, dispatchDailyStatus] = useReducer(
    dailyStatusReducer,
    initialDailyStatus,
  )
  const {
    isTodayCompleted,
    todayScore,
    screenshotsFound,
    isLoading,
    yesterdayChallenge,
    previewAvailable,
  } = dailyStatus
  const timeRemaining = useNextDailyCountdown()
  const isOnline = useOnline()
  const billingEntitlement = useBillingStore((state) => state.entitlement)
  const billingPrices = useBillingStore((state) => state.prices)
  const fetchBillingPrices = useBillingStore((state) => state.fetchPrices)
  const showPremiumTeaser = !billingEntitlement?.isPremium

  useEffect(() => {
    if (!showPremiumTeaser) return
    void fetchBillingPrices()
  }, [showPremiumTeaser, fetchBillingPrices])

  const monthlyPriceLabel = useMemo(() => {
    const monthly = billingPrices.find((p) => p.tier === 'premium_monthly' && p.active)
    if (!monthly) return null
    return new Intl.NumberFormat(i18n.language, {
      style: 'currency',
      currency: monthly.currency.toUpperCase(),
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(monthly.unitAmount / 100)
  }, [billingPrices, i18n.language])

  const reducedMotion = useReducedMotionSafe()

  const motionProps = (props: MotionProps): MotionProps => (reducedMotion ? {} : props)

  const [messageSeed] = useState(Math.random)

  const humorousMessage = useMemo(() => {
    if (!isTodayCompleted) return ''

    let category: 'perfect' | 'excellent' | 'good' | 'average' | 'low'

    if (screenshotsFound === 10 && todayScore >= 4500) {
      category = 'perfect'
    } else if (todayScore >= 3500 || screenshotsFound >= 8) {
      category = 'excellent'
    } else if (todayScore >= 2000 || screenshotsFound >= 6) {
      category = 'good'
    } else if (todayScore >= 1000 || screenshotsFound >= 4) {
      category = 'average'
    } else {
      category = 'low'
    }

    const messages = t(`home.completionMessages.${category}`, { returnObjects: true }) as string[]
    return messages[Math.floor(messageSeed * messages.length)]
  }, [isTodayCompleted, todayScore, screenshotsFound, messageSeed, t])

  useEffect(() => {
    if (session?.user?.id) return
    let cancelled = false
    gameApi.getPreview()
      .then(() => { if (!cancelled) dispatchDailyStatus({ type: 'previewAvailable', available: true }) })
      .catch(() => { if (!cancelled) dispatchDailyStatus({ type: 'previewAvailable', available: false }) })
    return () => { cancelled = true }
  }, [session?.user?.id])

  useEffect(() => {
    const checkTodayChallenge = async () => {
      if (!session?.user?.id) {
        dispatchDailyStatus({ type: 'loadingDone' })
        return
      }

      try {
        const data = await gameApi.getTodayChallenge()
        dispatchDailyStatus({
          type: 'todayLoaded',
          isCompleted: !!data.userSession?.isCompleted,
          totalScore: data.userSession?.totalScore ?? 0,
          screenshotsFound: data.userSession?.screenshotsFound ?? 0,
          yesterdayChallenge: data.yesterdayChallenge ?? null,
        })
      } catch (error) {
        console.error('Failed to check today challenge:', error)
        dispatchDailyStatus({ type: 'loadingDone' })
      }
    }

    checkTodayChallenge()
  }, [session?.user?.id])

  return (
    <>
      <WelcomeModal />
      <div className="mx-auto w-full max-w-4xl space-y-12 px-4 py-8 sm:px-6 sm:py-12 md:space-y-16">
        <m.div
          {...motionProps({
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            transition: { duration: 0.3 },
          })}
        >
          <div className="group mb-4 size-12 sm:mb-6 sm:size-16">
            <BoxMark open={!isTodayCompleted} className="size-full" />
          </div>

          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl md:text-6xl">
            {t('home.headline')}
          </h1>

          <p className="mt-3 max-w-2xl text-base text-muted-foreground sm:text-lg">
            {t('home.subtitle')}
          </p>

          <HomeSocialProof />
        </m.div>

        <div className="space-y-4">
          <StreakRiskBanner />
          <HomeDailyCta
          status={{
            isLoading,
            isTodayCompleted,
            isOnline,
            hasSession: !!session,
            previewAvailable,
          }}
          todayScore={todayScore}
          screenshotsFound={screenshotsFound}
          humorousMessage={humorousMessage}
          timeRemaining={timeRemaining}
          yesterdayChallenge={yesterdayChallenge}
          motionProps={motionProps}
          />
        </div>

        <HomeModesShowcase />

        {showPremiumTeaser && (
          <HomePremiumTeaser
            premiumHref={localizedPath('/premium')}
            monthlyPriceLabel={monthlyPriceLabel}
            motionProps={motionProps}
          />
        )}

        <HomeAchievementTeaser />
      </div>
    </>
  )
}
