import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { m, AnimatePresence } from 'framer-motion'
import { Button } from '@/components/ui/button'
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/ui/responsive-dialog'
import { useGameStore } from '@/stores/gameStore'
import { Loader2, Trophy, CheckCircle2 } from 'lucide-react'
import { toast } from '@/lib/toast'

export function EndGameButton() {
  const { t } = useTranslation()
  const [showConfirm, setShowConfirm] = useState(false)
  const [isEnding, setIsEnding] = useState(false)
  const [funSentence, setFunSentence] = useState('')

  const gamePhase = useGameStore((s) => s.gamePhase)
  const hasVisitedAllPositions = useGameStore((s) => s.hasVisitedAllPositions)
  const endGameAction = useGameStore((s) => s.endGameAction)
  const isSessionCompleted = useGameStore((s) => s.isSessionCompleted)
  const isSubmittingGuess = useGameStore((s) => s.isSubmittingGuess)

  const openConfirm = () => {
    const sentences = t('game.endGame.confirmDescriptions', { returnObjects: true }) as string[]
    setFunSentence(sentences[Math.floor(Math.random() * sentences.length)])
    setShowConfirm(true)
  }

  const canShowButton = gamePhase === 'playing' && hasVisitedAllPositions() && !isSessionCompleted

  const handleEndGame = async () => {
    setIsEnding(true)
    try {
      await endGameAction()
      setShowConfirm(false)
    } catch {
      toast.error(t('game.endGame.error'))
    } finally {
      setIsEnding(false)
    }
  }

  return (
    <>
      <AnimatePresence>
        {canShowButton && (
          <m.div
            initial={{ opacity: 0, scaleY: 0 }}
            animate={{ opacity: 1, scaleY: 1 }}
            exit={{ opacity: 0, scaleY: 0 }}
            style={{ originY: 0 }}
            transition={{
              type: 'spring',
              stiffness: 500,
              damping: 35,
            }}
          >
            <Button
              type="button"
              variant="gaming"
              onClick={openConfirm}
              disabled={isSubmittingGuess}
              className="w-full gap-1.5 rounded-t-none rounded-b-xl px-3 font-semibold hover:scale-100"
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
              {t('game.endGame.button')}
            </Button>
          </m.div>
        )}
      </AnimatePresence>

      <ResponsiveDialog open={showConfirm} onOpenChange={setShowConfirm}>
        <ResponsiveDialogContent className="sm:max-w-md">
          <ResponsiveDialogHeader className="text-center sm:text-center">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-linear-to-br from-neon-purple/20 to-neon-pink/20 ring-2 ring-primary/30">
              <Trophy className="size-8 text-primary" aria-hidden="true" />
            </div>
            <ResponsiveDialogTitle className="text-xl">{t('game.endGame.confirmTitle')}</ResponsiveDialogTitle>
          </ResponsiveDialogHeader>

          <ResponsiveDialogDescription className="py-2 sm:py-4 text-center text-sm sm:text-base italic">
            "{funSentence}"
          </ResponsiveDialogDescription>

          <ResponsiveDialogFooter className="sm:flex-col-reverse">
            <Button
              variant="ghost"
              onClick={() => setShowConfirm(false)}
              disabled={isEnding}
              className="w-full"
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="gaming"
              size="lg"
              onClick={handleEndGame}
              disabled={isEnding}
              aria-busy={isEnding}
              className="w-full"
            >
              {isEnding ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trophy className="size-4" aria-hidden="true" />
              )}
              {t('game.endGame.confirm')}
            </Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  )
}
