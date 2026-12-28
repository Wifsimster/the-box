import type { ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { m, type MotionProps } from 'framer-motion'
import { ArrowRight, Crosshair, MapPin, type LucideProps } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { GradientIcon } from '@/components/ui/gradient-icon'
import { useLocalizedPath } from '@/hooks/useLocalizedPath'
import { useReducedMotionSafe } from '@/hooks/useReducedMotionSafe'
import { useFeatures, type RuntimeFeatures } from '@/hooks/useFeatures'
import { filterByFeatures } from '@/lib/dailyFirst'
import { cn } from '@/lib/utils'

interface ModeCard {
  key: string
  path: string
  icon: ComponentType<LucideProps>
  titleKey: string
  descriptionKey: string
  badgeKey: string
  feature?: keyof RuntimeFeatures
}

const MODES: ModeCard[] = [
  {
    key: 'geo',
    path: '/geo',
    icon: MapPin,
    titleKey: 'common.geo',
    descriptionKey: 'home.modes.geo.description',
    badgeKey: 'common.alpha',
    feature: 'geoCommunity',
  },
  {
    key: 'geogamers',
    path: '/panorama',
    icon: Crosshair,
    titleKey: 'common.geogamers',
    descriptionKey: 'home.modes.geogamers.description',
    badgeKey: 'common.new',
    feature: 'geogamers',
  },
]

export function HomeModesShowcase() {
  const { t } = useTranslation()
  const { localizedPath } = useLocalizedPath()
  const reducedMotion = useReducedMotionSafe()
  const features = useFeatures()
  const motionProps = (props: MotionProps): MotionProps =>
    reducedMotion ? {} : props

  const modes = filterByFeatures(MODES, features)
  if (modes.length === 0) return null

  return (
    <m.section
      {...motionProps({
        initial: { opacity: 0, y: 20 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.5, delay: 0.45 },
      })}
      aria-labelledby="home-modes-heading"
      className="w-full"
    >
      <div className="flex items-center gap-3 mb-4 sm:mb-6">
        <div className="min-w-0">
          <h2
            id="home-modes-heading"
            className="text-xl sm:text-2xl font-semibold leading-tight text-foreground"
          >
            {t('home.modes.heading')}
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            {t('home.modes.subheading', { count: modes.length })}
          </p>
        </div>
      </div>

      <div
        className={cn(
          'grid gap-3 sm:gap-5',
          modes.length > 1 ? 'sm:grid-cols-2' : 'sm:grid-cols-1',
        )}
      >
        {modes.map((mode) => {
          const Icon = mode.icon
          return (
            <Link
              key={mode.key}
              to={localizedPath(mode.path)}
              className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card p-(--card-padding) transition-colors hover:border-primary/50 active:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <div className="relative flex items-center gap-3 mb-3">
                <GradientIcon
                  icon={<Icon className="size-6" aria-hidden="true" />}
                  className="shrink-0"
                />
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <h3 className="text-base sm:text-lg font-bold leading-tight text-foreground">
                    {t(mode.titleKey)}
                  </h3>
                  <Badge
                    variant="outline"
                    className="text-xs text-muted-foreground"
                  >
                    {t(mode.badgeKey)}
                  </Badge>
                </div>
              </div>
              <p className="relative text-sm text-muted-foreground flex-1">
                {t(mode.descriptionKey)}
              </p>
              <span className="relative mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                {t('home.modes.cta')}
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          )
        })}
      </div>
    </m.section>
  )
}
