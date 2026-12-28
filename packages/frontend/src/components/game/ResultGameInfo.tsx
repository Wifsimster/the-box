import { useTranslation } from 'react-i18next'
import type { Game } from '@the-box/types'

interface ResultGameInfoProps {
  game: Game
  isCorrect: boolean
  userGuess: string | null
}

export function ResultGameInfo({ game, isCorrect, userGuess }: ResultGameInfoProps) {
  const { t } = useTranslation()

  return (
    <div className="mb-5 flex items-start gap-4">
      <div className="h-32 w-24 shrink-0 overflow-hidden rounded-md bg-secondary sm:h-40 sm:w-30">
        {game.coverImageUrl ? (
          <img src={game.coverImageUrl} alt="" className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center" aria-hidden="true">
            <span className="text-4xl font-semibold text-muted-foreground">{game.name[0]}</span>
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <h2 className="line-clamp-3 text-xl font-semibold leading-tight tracking-tight sm:text-2xl">
          {game.name}
        </h2>
        <dl className="mt-2 space-y-0.5 text-sm">
          {game.releaseYear && <Fact label={t('game.releaseYear')} value={game.releaseYear} />}
          {game.metacritic != null && <Fact label={t('game.metascore')} value={game.metacritic} />}
          {game.publisher && <Fact label={t('game.publisher')} value={game.publisher} />}
          {game.developer && <Fact label={t('game.developer')} value={game.developer} />}
        </dl>
        {!isCorrect && userGuess && (
          <p className="mt-2 break-words text-sm text-muted-foreground">
            {t('game.yourGuess')}: <span className="text-error line-through">{userGuess}</span>
          </p>
        )}
      </div>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="break-words">
      <dt className="inline text-muted-foreground">{label}: </dt>
      <dd className="inline text-foreground">{value}</dd>
    </div>
  )
}
