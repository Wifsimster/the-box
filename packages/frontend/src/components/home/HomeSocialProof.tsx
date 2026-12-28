import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { m } from 'framer-motion'
import { Users } from 'lucide-react'

export function HomeSocialProof() {
  const { t, i18n } = useTranslation()
  const [count, setCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetch('/api/leaderboard/today/count')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.success) setCount(Number(json.data?.count ?? 0))
      })
      .catch(() => {
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (count <= 0) return null

  const formatted = new Intl.NumberFormat(i18n.language).format(count)

  return (
    <m.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.3 }}
      className="mt-4"
    >
      <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
        <Users className="size-4 text-muted-foreground" aria-hidden="true" />
        {t('home.playersToday', { count, formatted })}
      </span>
    </m.div>
  )
}
