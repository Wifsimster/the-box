import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, CircleUserRound } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { AvatarFrame } from '@/components/ui/avatar-frame'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useFeatures } from '@/hooks/useFeatures'
import { avatarFrameLabel } from '@/lib/avatarFrames'
import { cn } from '@/lib/utils'
import { useCosmeticsStore } from '@/stores/cosmeticsStore'

interface AvatarFramePickerProps {
  userId: string
  avatarUrl: string | null
  userInitials: string
}

export function AvatarFramePicker({ userId, avatarUrl, userInitials }: AvatarFramePickerProps) {
  const { t, i18n } = useTranslation()
  const { geogamers } = useFeatures()
  const status = useCosmeticsStore((s) => s.status)
  const ownedFrames = useCosmeticsStore((s) => s.ownedFrames)
  const avatarFrame = useCosmeticsStore((s) => s.avatarFrame)
  const saving = useCosmeticsStore((s) => s.saving)
  const load = useCosmeticsStore((s) => s.load)
  const wearFrame = useCosmeticsStore((s) => s.wearFrame)
  const [saveFailed, setSaveFailed] = useState(false)

  useEffect(() => {
    void load(userId)
  }, [load, userId])

  const handleSelect = async (itemKey: string | null) => {
    setSaveFailed(false)
    setSaveFailed(!(await wearFrame(itemKey)))
  }

  const hasFrames = ownedFrames.length > 0
  const options = [null, ...ownedFrames]

  return (
    <Card data-testid="avatar-frame-picker">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CircleUserRound className="size-5 text-primary" aria-hidden="true" />
          {t('cosmetics.title')}
        </CardTitle>
        <CardDescription>{t('cosmetics.description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {hasFrames && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {options.map((itemKey) => {
              const isSelected = itemKey === avatarFrame
              return (
                <button
                  key={itemKey ?? 'none'}
                  type="button"
                  onClick={() => void handleSelect(itemKey)}
                  disabled={saving}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex flex-col items-center gap-3 rounded-lg border p-4 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'border-primary bg-primary/10'
                      : 'border-border/60 bg-card/40 hover:border-primary/40',
                  )}
                >
                  <AvatarFrame itemKey={itemKey}>
                    <Avatar className="size-16">
                      <AvatarImage src={avatarUrl ?? undefined} alt="" />
                      <AvatarFallback className="bg-linear-to-br from-primary/20 to-primary/5 text-lg font-bold text-primary">
                        {userInitials}
                      </AvatarFallback>
                    </Avatar>
                  </AvatarFrame>
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    {itemKey
                      ? avatarFrameLabel(itemKey, t, i18n.language)
                      : t('cosmetics.none')}
                    {isSelected && <Check className="size-4 shrink-0 text-success" aria-hidden="true" />}
                  </span>
                </button>
              )
            })}
          </div>
        )}
        {!hasFrames && (status === 'idle' || status === 'loading') && (
          <div aria-busy="true">
            <span className="sr-only" role="status">{t('common.loading')}</span>
            <Skeleton className="h-32 w-full" />
          </div>
        )}
        {!hasFrames && status === 'ready' && (
          <p className="text-sm text-muted-foreground">
            {t(geogamers ? 'cosmetics.emptyWithGeogamers' : 'cosmetics.empty')}
          </p>
        )}
        {!hasFrames && status === 'error' && (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="text-sm text-muted-foreground">{t('cosmetics.loadError')}</p>
            <Button variant="outline" onClick={() => void load(userId)}>
              {t('common.retry')}
            </Button>
          </div>
        )}
        {saveFailed && (
          <p role="alert" className="text-sm text-destructive">{t('cosmetics.saveError')}</p>
        )}
      </CardContent>
    </Card>
  )
}
