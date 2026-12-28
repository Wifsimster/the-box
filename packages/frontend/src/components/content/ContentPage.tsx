import { PageHero } from '@/components/layout/PageHero'
import { useHashScroll } from '@/hooks/useHashScroll'

interface ContentPageProps {
  title: string
  subtitle?: string
  children: React.ReactNode
}

export function ContentPage({ title, subtitle, children }: ContentPageProps) {
  useHashScroll()

  return (
    <PageHero title={title} subtitle={subtitle} width="narrow">
      <div className="space-y-6 sm:space-y-8">{children}</div>
    </PageHero>
  )
}
