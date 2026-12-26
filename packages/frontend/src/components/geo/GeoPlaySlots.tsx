import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
    TransformComponent,
    TransformWrapper,
    useControls,
} from 'react-zoom-pan-pinch'
import type { GeoPoint } from '@the-box/types'
import {
    AlertTriangle,
    ArrowRight,
    Check,
    ChevronLeft,
    ChevronRight,
    EyeOff,
    Gamepad2,
    Loader2,
    Map as MapIcon,
    MapPin,
    RefreshCw,
    Shuffle,
    SkipForward,
    Sparkles,
    Trophy,
    X,
    Zap,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { GeoWelcome } from '@/components/geo/GeoWelcome'
import { StatePanel } from '@/components/geo/StatePanel'
import { RUN_LENGTH, useGeoFreePlayStore } from '@/stores/geoFreePlayStore'
import { useCountUp } from '@/hooks/useCountUp'
import { isPlaceholderImageUrl } from '@/lib/geo-image'
import { GEO_ROUND_MAX, geoScoreTier } from '@/lib/geo-score-tiers'
import { cn } from '@/lib/utils'

export function ScreenshotPanel({
    imageUrl,
    gameName,
    loading,
    empty,
    exhausted,
    allCompleted,
    authRequired,
    loginHref,
    registerHref,
    pinsToday,
    language,
    canIgnoreCurrent,
    errorMessage,
    onPickGame,
    onQuickPlay,
    onStartRun,
    onCheckForNew,
    onIgnoreCurrent,
    onRetry,
}: {
    imageUrl: string | null
    gameName: string | null
    loading: boolean
    empty: boolean
    exhausted: boolean
    allCompleted: boolean
    authRequired: boolean
    loginHref: string
    registerHref: string
    pinsToday: number | null
    language: string
    canIgnoreCurrent: boolean
    errorMessage: string | null
    onPickGame: () => void
    onQuickPlay: () => void
    onStartRun: () => void
    onCheckForNew: () => void
    onIgnoreCurrent: () => void
    onRetry?: () => void
}) {
    const { t } = useTranslation()
    const safeUrl = imageUrl && !isPlaceholderImageUrl(imageUrl) ? imageUrl : null

    if (exhausted && allCompleted) {
        return (
            <StatePanel
                icon={<Sparkles className="size-8 text-neon-pink" aria-hidden />}
                title={t('geo.play.allDone.title', "You've completed The Box!")}
                body={t(
                    'geo.play.allDone.body',
                    "Bravo! You've guessed every screenshot in every game in your catalog. We'll ping you when new ones are added.",
                )}
                actions={
                    <Button onClick={onCheckForNew} variant="outline">
                        <RefreshCw className="size-4 mr-2" aria-hidden />
                        {t('geo.play.exhausted.checkForNew', 'Check for new screenshots')}
                    </Button>
                }
            />
        )
    }

    if (exhausted) {
        return (
            <StatePanel
                icon={<Trophy className="size-8 text-neon-pink" aria-hidden />}
                title={t('geo.play.exhausted.title', "You've seen every screenshot")}
                body={t(
                    'geo.play.exhausted.body',
                    "Nice run! You've guessed every available screenshot for this game. We'll let you know when new ones are added.",
                )}
                bodyMaxWidthClass="max-w-xs"
                actions={
                    <>
                        <Button onClick={onPickGame} variant="gaming">
                            <Gamepad2 className="size-4 mr-2" aria-hidden />
                            {t('geo.play.exhausted.pickAnother', 'Pick another game')}
                        </Button>
                        <Button onClick={onCheckForNew} variant="outline">
                            <RefreshCw className="size-4 mr-2" aria-hidden />
                            {t('geo.play.exhausted.checkForNew', 'Check for new screenshots')}
                        </Button>
                    </>
                }
                footnote={
                    canIgnoreCurrent ? (
                        <button
                            type="button"
                            onClick={onIgnoreCurrent}
                            className="inline-flex min-h-11 items-center gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
                        >
                            <EyeOff className="size-3.5" aria-hidden />
                            {t(
                                'geo.play.exhausted.markIgnored',
                                "I don't want to see this game again",
                            )}
                        </button>
                    ) : undefined
                }
            />
        )
    }

    if (authRequired) {
        return (
            <StatePanel
                icon={<MapPin className="size-8 text-neon-pink" aria-hidden />}
                title={t('geo.play.auth.title', 'Sign in to drop pins')}
                body={t(
                    'geo.play.auth.body',
                    'Help us map the world of video games — drop a pin where each scene takes place.',
                )}
                backdropUrl={safeUrl}
                actions={
                    <>
                        <Button asChild variant="gaming" className="min-h-12">
                            <Link to={loginHref}>
                                {t('geo.play.auth.login', 'Sign in')}
                            </Link>
                        </Button>
                        <Button asChild variant="outline" className="min-h-12">
                            <Link to={registerHref}>
                                {t('geo.play.auth.register', 'Create account')}
                            </Link>
                        </Button>
                    </>
                }
            />
        )
    }

    if (errorMessage) {
        return (
            <StatePanel
                role="alert"
                icon={<AlertTriangle className="size-8 text-destructive" aria-hidden />}
                title={t('common.error', 'Error')}
                body={errorMessage}
                actions={
                    onRetry ? (
                        <Button onClick={onRetry} variant="outline">
                            <RefreshCw className="size-4 mr-2" aria-hidden />
                            {t('common.retry', 'Retry')}
                        </Button>
                    ) : undefined
                }
            />
        )
    }

    if (empty) {
        return (
            <GeoWelcome
                pinsToday={pinsToday}
                language={language}
                runLength={RUN_LENGTH}
                onQuickPlay={onQuickPlay}
                onPickGame={onPickGame}
                onStartRun={onStartRun}
            />
        )
    }

    if (loading || !safeUrl) {
        return <PanelSkeleton />
    }

    const altText = gameName
        ? t('geo.daily.screenshotOf', 'Screenshot from {{game}}', { game: gameName })
        : t('geo.daily.screenshot', 'Screenshot')
    return <ZoomablePhoto src={safeUrl} alt={altText} />
}

function ZoomablePhoto({ src, alt }: { src: string; alt: string }) {
    const [scale, setScale] = useState(1)
    return (
        <TransformWrapper
            key={src}
            initialScale={1}
            minScale={1}
            maxScale={5}
            centerOnInit
            doubleClick={{ mode: 'toggle', step: 1.5 }}
            wheel={{ step: 0.2 }}
            pinch={{ step: 5 }}
            panning={{ disabled: false, velocityDisabled: true }}
            onTransform={(ref) => setScale(ref.state.scale)}
        >
            {scale > 1.01 && <ResetZoomButton />}
            <TransformComponent
                wrapperClass="!size-full"
                contentClass="!size-full"
            >
                <img
                    src={src}
                    alt={alt}
                    className="size-full object-contain select-none"
                    draggable={false}
                    loading="eager"
                    decoding="async"
                    fetchPriority="high"
                />
            </TransformComponent>
        </TransformWrapper>
    )
}

function ResetZoomButton() {
    const { t } = useTranslation()
    const { resetTransform } = useControls()
    return (
        <button
            type="button"
            onClick={() => resetTransform()}
            className="absolute right-2 top-2 z-20 inline-flex items-center gap-1 rounded-full bg-scrim/60 px-3 py-1.5 text-xs text-on-scrim shadow backdrop-blur min-h-11 hover:bg-scrim/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-pink"
            aria-label={t('geo.play.resetZoom', 'Reset zoom')}
        >
            <RefreshCw className="size-3" aria-hidden />
            {t('geo.play.resetZoom', 'Reset zoom')}
        </button>
    )
}

function PanelSkeleton() {
    const { t } = useTranslation()
    return (
        <output className="block size-full p-2" aria-busy="true">
            <Skeleton className="size-full" />
            <span className="sr-only">{t('common.loading', 'Loading…')}</span>
        </output>
    )
}

export function MapChunkLoader() {
    return <PanelSkeleton />
}

export function MapPlaceholder({
    hasGame,
    multiMap,
    onPickMap,
}: {
    hasGame: boolean
    multiMap: boolean
    onPickMap: () => void
}) {
    const { t } = useTranslation()
    return (
        <div className="flex size-full flex-col items-center justify-center gap-3 px-6 text-center">
            <MapIcon className="size-8 text-muted-foreground" aria-hidden />
            <p className="text-sm text-muted-foreground max-w-xs">
                {!hasGame
                    ? t(
                          'geo.play.map.empty.noGame',
                          'Pick a game first — the map list shows up here once you have one.',
                      )
                    : multiMap
                      ? t(
                            'geo.play.map.empty.multi',
                            'This game has several maps. Pick one to start guessing.',
                        )
                      : t(
                            'geo.play.map.empty.none',
                            'No playable maps for this game yet.',
                        )}
            </p>
            {hasGame && multiMap && (
                <Button onClick={onPickMap} variant="outline">
                    <MapIcon className="size-4 mr-2" aria-hidden />
                    {t('geo.play.pickMap', 'Pick a map')}
                </Button>
            )}
        </div>
    )
}

const TIER_TEXT_CLASS = {
    high: 'text-score-high',
    mid: 'text-score-mid',
    low: 'text-score-low',
} as const

const TIER_BG_CLASS = {
    high: 'bg-score-high',
    mid: 'bg-score-mid',
    low: 'bg-score-low',
} as const

const TIER_LABEL_KEY = {
    high: ['geo.play.result.tierLabel.high', 'Excellent!'],
    mid: ['geo.play.result.tierLabel.mid', 'Nice one!'],
    low: ['geo.play.result.tierLabel.low', 'Way off…'],
} as const

export function ResultSheet({
    score,
    distance,
    wrongMap,
    pinCount,
    language,
    correctMapLabel,
    previousBest,
    runTotal,
}: {
    score: number
    distance: number
    wrongMap: boolean
    pinCount: number
    language: string
    correctMapLabel: string | null
    previousBest: number | null
    runTotal: number | null
}) {
    const { t } = useTranslation()
    const tier = geoScoreTier(score)
    const animated = useCountUp(score, 500)
    const distancePct = (distance * 100).toLocaleString(language, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
    })
    const isNewBest = !wrongMap && (previousBest == null || score > previousBest)
    return (
        <output
            aria-live="polite"
            aria-atomic="true"
            className={cn(
                'block mx-auto max-w-md rounded-2xl border bg-scrim/80 px-4 py-3.5 backdrop-blur',
                'motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 motion-safe:duration-(--duration-normal)',
                wrongMap
                    ? 'border-destructive/60'
                    : tier === 'high'
                      ? 'border-success/50'
                      : 'border-on-scrim/15',
            )}
            style={
                !wrongMap && tier === 'high'
                    ? { boxShadow: 'var(--glow-success)' }
                    : undefined
            }
        >
            <span className="sr-only">
                {t('geo.play.result.announce', {
                    defaultValue: 'Score {{score}} — {{percent}}% from the target',
                    score: score.toLocaleString(language),
                    percent: distancePct,
                })}
            </span>
            <div aria-hidden className="text-on-scrim">
                <div className="flex items-end justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <Trophy
                            className={cn('size-5', TIER_TEXT_CLASS[tier])}
                        />
                        <span
                            className={cn(
                                'text-3xl font-bold tabular-nums leading-none',
                                TIER_TEXT_CLASS[tier],
                            )}
                        >
                            {animated.toLocaleString(language)}
                        </span>
                        <span
                            className={cn(
                                'text-xs font-semibold',
                                wrongMap ? 'text-on-scrim/70' : TIER_TEXT_CLASS[tier],
                            )}
                        >
                            {wrongMap
                                ? t('geo.daily.score', 'Score')
                                : t(TIER_LABEL_KEY[tier][0], TIER_LABEL_KEY[tier][1])}
                        </span>
                    </div>
                    <span className="text-xs text-on-scrim/70">
                        {t('geo.play.result.fromTarget', {
                            defaultValue: '{{percent}}% from the target',
                            percent: distancePct,
                        })}
                    </span>
                </div>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-on-scrim/10">
                    <div
                        className={cn(
                            'h-full rounded-full motion-safe:transition-[width] motion-safe:duration-(--duration-slow)',
                            TIER_BG_CLASS[tier],
                        )}
                        style={{
                            width: `${Math.min(100, (score / GEO_ROUND_MAX) * 100)}%`,
                        }}
                    />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-on-scrim/70">
                    <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3 text-neon-pink" />
                        {t('geo.daily.pinCount', { count: pinCount })}
                    </span>
                    {runTotal != null ? (
                        <span className="font-medium text-neon-cyan">
                            {t('geo.play.run.total', {
                                defaultValue: 'Run total: {{score}}',
                                score: runTotal.toLocaleString(language),
                            })}
                        </span>
                    ) : isNewBest ? (
                        <span className="font-medium text-score-high">
                            {t('geo.play.result.newBest', 'New personal best!')}
                        </span>
                    ) : previousBest != null ? (
                        <span>
                            {t('geo.play.result.best', {
                                defaultValue: 'Personal best: {{score}}',
                                score: previousBest.toLocaleString(language),
                            })}
                        </span>
                    ) : null}
                </div>
                {wrongMap && (
                    <p className="mt-2 text-xs text-destructive">
                        {t('geo.daily.wrongMap.banner', 'Wrong map — score floored.')}
                        {correctMapLabel && (
                            <>
                                {' '}
                                {t('geo.play.result.correctMap', {
                                    defaultValue: 'The correct map was: {{map}}',
                                    map: correctMapLabel,
                                })}
                            </>
                        )}
                    </p>
                )}
            </div>
        </output>
    )
}

function ProgressRing({
    played,
    total,
    language,
}: {
    played: number
    total: number
    language: string
}) {
    const { t } = useTranslation()
    const fraction = Math.min(1, played / total)
    const r = 7
    const circumference = 2 * Math.PI * r
    return (
        <span
            role="img"
            aria-label={t('geo.play.progressAria', {
                defaultValue: '{{played}} of {{total}} screenshots played',
                played,
                total,
            })}
            className="inline-flex shrink-0 items-center gap-1.5 text-neon-cyan"
        >
            <svg viewBox="0 0 20 20" className="size-4 -rotate-90" aria-hidden>
                <circle
                    cx="10"
                    cy="10"
                    r={r}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.25"
                    strokeWidth="2.5"
                />
                {fraction > 0 && (
                    <circle
                        cx="10"
                        cy="10"
                        r={r}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeDasharray={`${fraction * circumference} ${circumference}`}
                    />
                )}
            </svg>
            <span className="tabular-nums" aria-hidden>
                {played.toLocaleString(language)}/{total.toLocaleString(language)}
            </span>
        </span>
    )
}

export function ContextHeader({
    gameLabel,
    mapLabel,
    showMapButton,
    playedCount,
    totalCount,
    language,
    run,
    onChangeGame,
    onChangeMap,
    onEndRun,
}: {
    gameLabel: string | null
    mapLabel: string | null
    showMapButton: boolean
    playedCount: number | null
    totalCount: number | null
    language: string
    run: { current: number; total: number } | null
    onChangeGame: () => void
    onChangeMap: () => void
    onEndRun: () => void
}) {
    const { t } = useTranslation()
    const [confirmEndRun, setConfirmEndRun] = useState(false)
    return (
        <div className="flex flex-wrap items-center gap-2 text-xs text-on-scrim/80">
            <button
                type="button"
                onClick={onChangeGame}
                className="inline-flex items-center gap-1.5 rounded-full border border-on-scrim/20 bg-scrim/40 min-h-11 px-3 py-2 hover:border-neon-pink/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-pink"
            >
                <Gamepad2 className="size-3.5" aria-hidden />
                <span className="max-w-[14rem] truncate" lang={gameLabel ? 'en' : undefined}>
                    {gameLabel ?? t('geo.play.changeGame', 'Choose game')}
                </span>
            </button>
            {showMapButton && (
                <button
                    type="button"
                    onClick={onChangeMap}
                    className="inline-flex items-center gap-1.5 rounded-full border border-on-scrim/20 bg-scrim/40 min-h-11 px-3 py-2 hover:border-neon-pink/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-pink"
                >
                    <MapIcon className="size-3.5" aria-hidden />
                    <span className="max-w-[14rem] truncate" lang={mapLabel ? 'en' : undefined}>
                        {mapLabel ?? t('geo.play.changeMap', 'Choose map')}
                    </span>
                </button>
            )}
            {run ? (
                <span className="inline-flex items-center gap-0.5 rounded-full border border-neon-cyan/40 bg-scrim/40 pl-3 pr-1 text-neon-cyan">
                    <Zap className="size-3.5" aria-hidden />
                    <span className="ml-1 tabular-nums">
                        {t('geo.play.run.chip', {
                            defaultValue: 'Run {{current}}/{{total}}',
                            current: run.current,
                            total: run.total,
                        })}
                    </span>
                    {confirmEndRun ? (
                        <button
                            type="button"
                            onClick={onEndRun}
                            onBlur={() => setConfirmEndRun(false)}
                            autoFocus
                            className="ml-1 inline-flex min-h-11 items-center gap-1 rounded-full bg-destructive/20 px-3 font-medium text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-pink"
                        >
                            <X className="size-4" aria-hidden />
                            {t('geo.play.run.abandonConfirm', 'Abandon?')}
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setConfirmEndRun(true)}
                            aria-label={t('geo.play.run.abandon', 'Abandon the run')}
                            title={t('geo.play.run.abandon', 'Abandon the run')}
                            className="inline-flex size-11 items-center justify-center rounded-full text-neon-cyan/80 hover:text-on-scrim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-pink"
                        >
                            <X className="size-4" aria-hidden />
                        </button>
                    )}
                </span>
            ) : (
                playedCount != null &&
                totalCount != null &&
                totalCount > 0 && (
                    <ProgressRing
                        played={playedCount}
                        total={totalCount}
                        language={language}
                    />
                )
            )}
        </div>
    )
}

export function Dock({
    onShuffleAllGames,
    onPrevious,
    onNext,
    canGoPrevious,
    canGoNext,
    onSubmit,
    onNextRound,
    onSkip,
    onClearPin,
    onStartRun,
    onPlaceByCoords,
    canSubmit,
    runActive,
    runComplete,
    phase,
}: {
    onShuffleAllGames: () => void
    onPrevious: () => void
    onNext: () => void
    canGoPrevious: boolean
    canGoNext: boolean
    onSubmit: () => void
    onNextRound: () => void
    onSkip: () => void
    onClearPin: () => void
    onStartRun: () => void
    onPlaceByCoords: (point: GeoPoint) => void
    canSubmit: boolean
    runActive: boolean
    runComplete: boolean
    phase: ReturnType<typeof useGeoFreePlayStore.getState>['phase']
}) {
    const { t } = useTranslation()
    const submitting = phase === 'submitting'
    const revealed = phase === 'revealed'
    const loading = phase === 'loading'
    const hasDraft = canSubmit || submitting

    return (
        <div className="flex flex-col gap-2">
            {revealed ? (
                <Button
                    type="button"
                    onClick={onNextRound}
                    variant="gaming"
                    className="min-h-12 w-full"
                >
                    {runComplete
                        ? t('geo.play.run.recapCta', 'See the recap')
                        : t('geo.play.next', 'Next round')}
                    <ArrowRight className="size-4 ml-2" aria-hidden />
                </Button>
            ) : hasDraft ? (
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={onClearPin}
                        disabled={submitting}
                        className="size-12 min-h-12 min-w-12 text-on-scrim/80 hover:text-on-scrim"
                        aria-label={t('geo.play.clearPin', 'Remove pin')}
                        title={t('geo.play.clearPin', 'Remove pin')}
                    >
                        <X className="size-5" aria-hidden />
                    </Button>
                    <Button
                        type="button"
                        onClick={onSubmit}
                        disabled={submitting}
                        variant="gaming"
                        className="min-h-12 flex-1"
                        aria-live="polite"
                    >
                        {submitting ? (
                            <Loader2 className="size-4 mr-2 animate-spin" aria-hidden />
                        ) : (
                            <Check className="size-4 mr-2" aria-hidden />
                        )}
                        {t('geo.play.confirm', 'Confirm pin')}
                    </Button>
                </div>
            ) : (
                <div className="flex items-center justify-center gap-1.5">
                    {!runActive && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={onPrevious}
                            className="size-12 min-h-12 min-w-12 text-on-scrim/80 hover:text-on-scrim"
                            disabled={!canGoPrevious || loading}
                            aria-label={t('geo.play.previous', 'Previous screenshot')}
                            title={t('geo.play.previous', 'Previous screenshot')}
                        >
                            <ChevronLeft className="size-5" aria-hidden />
                        </Button>
                    )}
                    {!runActive && (
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={onShuffleAllGames}
                            className="min-h-12 text-on-scrim/80 hover:text-on-scrim"
                            disabled={loading}
                            aria-label={t('geo.play.shuffleAllGames', 'Random game')}
                            title={t('geo.play.shuffleAllGames', 'Random game')}
                        >
                            <Shuffle className="size-4 sm:mr-1.5" aria-hidden />
                            <span className="hidden sm:inline">
                                {t('geo.play.shuffleAllGames', 'Random game')}
                            </span>
                        </Button>
                    )}
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={onSkip}
                        className="min-h-12 text-on-scrim/80 hover:text-on-scrim"
                        disabled={loading}
                        aria-label={t('geo.play.skip', "I don't know — skip this one")}
                        title={t('geo.play.skip', "I don't know — skip this one")}
                    >
                        <SkipForward className="size-4 mr-1.5" aria-hidden />
                        {t('geo.play.skipShort', 'Skip')}
                    </Button>
                    {!runActive && (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onStartRun}
                            className="min-h-12 rounded-full border-neon-cyan/50 bg-transparent text-neon-cyan hover:bg-neon-cyan/10 hover:text-neon-cyan"
                            disabled={loading}
                            aria-label={t('geo.play.run.start', 'Start a run')}
                            title={t('geo.play.run.start', 'Start a run')}
                        >
                            <Zap className="size-4 mr-1.5" aria-hidden />
                            <span className="sm:hidden">
                                {t('geo.play.run.startShort', 'Run')}
                            </span>
                            <span className="hidden sm:inline">
                                {t('geo.play.run.start', 'Start a run')}
                            </span>
                        </Button>
                    )}
                    {!runActive && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={onNext}
                            className="size-12 min-h-12 min-w-12 text-on-scrim/80 hover:text-on-scrim"
                            disabled={!canGoNext || loading}
                            aria-label={t('geo.play.nextScreenshot', 'Next screenshot')}
                            title={t('geo.play.nextScreenshot', 'Next screenshot')}
                        >
                            <ChevronRight className="size-5" aria-hidden />
                        </Button>
                    )}
                </div>
            )}

            {!revealed && !hasDraft && (
                <CoordinateInput
                    onPlace={onPlaceByCoords}
                    disabled={loading}
                />
            )}
        </div>
    )
}

export function PinHintChip() {
    const { t } = useTranslation()
    return (
        <div
            aria-hidden
            className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex justify-center"
        >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-on-scrim/10 bg-scrim/60 px-3 py-1.5 text-center text-xs font-medium text-on-scrim shadow-overlay backdrop-blur">
                <MapPin className="size-3.5 shrink-0 text-neon-pink" aria-hidden />
                {t('geo.play.hint.tapMap', 'Tap the map to place your pin')}
            </span>
        </div>
    )
}

function CoordinateInput({
    onPlace,
    disabled,
}: {
    onPlace: (point: GeoPoint) => void
    disabled: boolean
}) {
    const { t } = useTranslation()
    const [x, setX] = useState('')
    const [y, setY] = useState('')

    const submit = (e: FormEvent) => {
        e.preventDefault()
        const xNum = Number.parseFloat(x)
        const yNum = Number.parseFloat(y)
        if (!Number.isFinite(xNum) || !Number.isFinite(yNum)) return
        const clamp = (n: number) => Math.min(100, Math.max(0, n)) / 100
        onPlace({ x: clamp(xNum), y: clamp(yNum) })
    }

    return (
        <details className="self-center text-xs text-on-scrim/80 [&:not([open]):not(:focus-within)]:sr-only">
            <summary className="cursor-pointer underline-offset-4 hover:text-on-scrim hover:underline min-h-11 inline-flex items-center px-2">
                {t('geo.play.coords.toggle', 'Place pin by coordinates')}
            </summary>
            <form
                onSubmit={submit}
                className="mt-2 flex flex-wrap items-end justify-center gap-2"
                aria-label={t(
                    'geo.play.coords.formLabel',
                    'Place a pin using x/y coordinates',
                )}
            >
                <label className="flex flex-col items-start gap-1 text-on-scrim/80">
                    <span>{t('geo.play.coords.x', 'X (%)')}</span>
                    <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        step={1}
                        value={x}
                        onChange={(e) => setX(e.target.value)}
                        disabled={disabled}
                        required
                        className="w-20 rounded border border-on-scrim/20 bg-scrim/40 p-2 text-center text-base md:text-sm text-on-scrim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-pink"
                    />
                </label>
                <label className="flex flex-col items-start gap-1 text-on-scrim/80">
                    <span>{t('geo.play.coords.y', 'Y (%)')}</span>
                    <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        step={1}
                        value={y}
                        onChange={(e) => setY(e.target.value)}
                        disabled={disabled}
                        required
                        className="w-20 rounded border border-on-scrim/20 bg-scrim/40 p-2 text-center text-base md:text-sm text-on-scrim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-pink"
                    />
                </label>
                <Button
                    type="submit"
                    variant="outline"
                    className="min-h-11"
                    disabled={disabled || x === '' || y === ''}
                >
                    {t('geo.play.coords.place', 'Place pin')}
                </Button>
            </form>
            <p className="mt-1 text-xs text-on-scrim/75 max-w-xs mx-auto text-center">
                {t(
                    'geo.play.coords.hint',
                    '0% is the top-left corner of the map, 100% is the bottom-right.',
                )}
            </p>
        </details>
    )
}
