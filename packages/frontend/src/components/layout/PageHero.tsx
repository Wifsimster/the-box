import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type PageWidth = 'narrow' | 'default' | 'wide'

interface PageHeroProps {
  title: string
  subtitle?: string
  width?: PageWidth
  children?: ReactNode
}

const widthClass: Record<PageWidth, string> = {
  narrow: 'max-w-2xl',
  default: 'max-w-4xl',
  wide: 'max-w-6xl',
}

export function PageHero({ title, subtitle, width = 'default', children }: PageHeroProps) {
  return (
    <div className={cn('mx-auto w-full px-4 py-8 sm:px-6 sm:py-12', widthClass[width])}>
      <header className="mb-6 sm:mb-8">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {subtitle && (
          <p className="mt-2 max-w-2xl text-base text-muted-foreground sm:text-lg">{subtitle}</p>
        )}
      </header>
      {children}
    </div>
  )
}
