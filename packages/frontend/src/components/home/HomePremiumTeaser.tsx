import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { m, type MotionProps } from 'framer-motion'
import { ArrowRight, Check } from 'lucide-react'

export function HomePremiumTeaser({
  premiumHref,
  monthlyPriceLabel,
  motionProps,
}: {
  premiumHref: string
  monthlyPriceLabel: string | null
  motionProps: (props: MotionProps) => MotionProps
}) {
  const { t } = useTranslation()
  return (
    <m.div
      {...motionProps({
        initial: { opacity: 0, y: 20 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.5, delay: 0.5 },
      })}
    >
      <Link
        to={premiumHref}
        className="group relative block overflow-hidden rounded-xl border border-border transition-colors hover:border-primary/50 active:border-primary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <div className="relative flex items-start gap-4 sm:gap-5 p-(--card-padding)">
          <div className="flex-1 min-w-0">
            <h2 className="text-xl sm:text-2xl font-semibold leading-tight text-foreground">
              {t('home.premium.title')}
            </h2>
            <p className="mt-1.5 hidden sm:block text-sm text-muted-foreground max-w-xl">
              {t('home.premium.subtitle')}
            </p>
            {monthlyPriceLabel && (
              <p className="mt-2 text-sm sm:text-base font-semibold text-foreground">
                {t('home.premium.priceFrom', { price: monthlyPriceLabel })}
              </p>
            )}
            <ul className="mt-3 grid gap-1.5 text-sm text-foreground">
              {[
                t('home.premium.perkArchive'),
                t('home.premium.perkHints'),
                t('home.premium.perkCosmetics'),
              ].map((perk) => (
                <li key={perk} className="flex items-start gap-2">
                  <Check className="size-4 mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
              {t('home.premium.cta')}
              <ArrowRight className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </div>
        </div>
      </Link>
    </m.div>
  )
}
