import type {
  GuessScoreItems,
  DailyReward,
  PublicEventType,
  SubscriptionStatus,
  Game,
  GameSearchResult,
  ImportState,
  ImportStatus,
  LeaderboardEntry,
  MonthlyLeaderboardEntry,
  RewardGrant,
  RewardGrantPayload,
  Screenshot,
  User,
  UserInventory,
  UserInventoryItem,
  GeoChallenge,
  GeoChallengeWithStatus,
  GeoContributorStats,
  GeoContributorTier,
  GeoContributorTierThreshold,
  GeoGuessResult,
  GeoLeaderboardEntry,
  GeoMap,
  GeoPinConfidence,
  GeoPinStatus,
  GeoPinSubmission,
  GeoPoint,
  GeoScreenshotCandidate,
  GeoScreenshotMeta,
} from '@the-box/types'

export interface ReferralUserInfo {
  id: string
  email: string
  referredBy: string | null
  referralClaimedAt: Date | null
}

export interface ReferralIdentity {
  id: string
  email: string
}

export interface UserLookup {

  findById(id: string): Promise<User | null>
  findByEmail(email: string): Promise<User | null>
  findByUsername(username: string): Promise<User | null>
  findByUsernameOrEmail(username: string, email: string): Promise<User | null>
}

export interface PlayerStreakStore {
  getCurrentStreak(userId: string): Promise<number>
  updateStreak(
    userId: string,
    currentStreak: number,
    longestStreak: number,
    playedAt?: Date
  ): Promise<void>
  getStreakGraceUsedAt(userId: string): Promise<Date | null>
  markStreakGraceUsed(userId: string): Promise<void>
}

export interface PlayerScoreStore {
  updateScore(userId: string, additionalScore: number): Promise<void>
}

export interface UserProfileStore {
  updateAvatarUrl(userId: string, avatarUrl: string | null): Promise<User | null>
  updateEmailMarketingConsent(userId: string, consent: boolean): Promise<User | null>
}

export interface ReferralRewardItem {
  itemType: string
  itemKey: string
  quantity: number
}

export interface ReferralUserStore {
  getReferralInfo(userId: string): Promise<ReferralUserInfo | null>
  getReferralIdentity(userId: string): Promise<ReferralIdentity | null>
  claimReferral(args: {
    refereeId: string
    referrerId: string
    refereeItems: ReferralRewardItem[]
    referrerItems: ReferralRewardItem[]
    rewardCap: number
    rewardWindowDays: number
  }): Promise<{ linked: boolean; referrerRewarded: boolean }>
  countReferralsMade(referrerId: string): Promise<number>
}

export type AchievementUserContext = Pick<UserLookup, 'findById'> &
  Pick<PlayerStreakStore, 'getCurrentStreak'>

export type GamePlayerStore = Pick<UserLookup, 'findById'> &
  PlayerStreakStore &
  PlayerScoreStore

export interface UserRepository
  extends UserLookup,
    PlayerStreakStore,
    PlayerScoreStore,
    UserProfileStore,
    ReferralUserStore {}


export interface GameLookup {

  findById(id: number): Promise<Game | null>
  findBySlug(slug: string): Promise<Game | null>
  findByRawgId(rawgId: number): Promise<Game | null>
}

export interface GameBrowse extends GameLookup {
  findAll(): Promise<Game[]>
  findPaginated(options: {
    page?: number
    limit?: number
    search?: string
    sortBy?: string
    sortOrder?: 'asc' | 'desc'
  }): Promise<{ games: Game[]; total: number; page: number; limit: number }>
  search(query: string, limit?: number): Promise<GameSearchResult[]>
}

export interface GameplayGameQuery {
  getGenresById(gameId: number): Promise<string[]>
  getGenresByScreenshotIds(screenshotIds: number[]): Promise<string[]>
  findGuessMatchCandidates(guessText: string, limit?: number): Promise<Game[]>
}

export interface GameCatalogWriter {
  create(data: Partial<Game>): Promise<Game>
  update(id: number, data: Partial<Game>): Promise<Game | null>
  delete(id: number): Promise<void>
  updateFromRawg(
    id: number,
    data: {
      name?: string
      releaseYear?: number
      developer?: string
      publisher?: string
      genres?: string[]
      platforms?: string[]
      coverImageUrl?: string
      metacritic?: number
      rawgId?: number
      aliases?: string[]
      lastSyncedAt?: Date
    }
  ): Promise<Game | null>
}

export interface GameRepository
  extends GameBrowse,
    GameplayGameQuery,
    GameCatalogWriter {}

export interface GameSessionRecord {
  id: string
  user_id: string
  daily_challenge_id: number
  current_tier: number
  current_position: number
  total_score: number
  streak_bonus_total: number
  is_completed: boolean
  is_catch_up: boolean
  started_at: Date
  completed_at: Date | null
}

export interface TierSessionRecord {
  id: string
  game_session_id: string
  tier_id: number
  score: number
  correct_answers: number
  wrong_guesses: number
  is_completed: boolean
  started_at: Date
  completed_at: Date | null
  round_started_at: Date | null
  round_position: number | null
  round_time_spent: Record<string, number>
  round_budget_enforced: boolean
}

export interface TierSessionWithContextRecord extends TierSessionRecord {
  user_id: string
  game_total_score: number
  game_session_started_at: Date
  game_session_id: string
  daily_challenge_id: number
  is_catch_up: boolean
  game_is_completed: boolean
  streak_bonus_enabled: boolean
  scoring_version: number
  game_streak_bonus_total: number
  tier_number: number
  time_limit_seconds: number
}

export interface GameHistoryRecord {
  session_id: string
  challenge_date: string
  total_score: number
  is_completed: boolean
  completed_at: Date | null
  rounds_correct: number
  total_screenshots: number
}

export interface GuessWithGameRecord {
  id: number
  tierSessionId: string
  screenshotId: number
  position: number
  tryNumber: number
  guessedGameId: number | null
  guessedText: string | null
  isCorrect: boolean
  timeTakenMs: number
  sessionElapsedMs: number
  scoreEarned: number
  powerUpUsed: string | null
  hintFromInventory: boolean
  letterPenalty: number
  streakBonus: number
  scoreBreakdown: GuessScoreItems | null
  correctGameId: number
  correctGameName: string
  correctGameSlug: string
  correctGameCoverImageUrl: string | null
  correctGameReleaseYear: number | null
  correctGameMetacritic: number | null
  correctGamePublisher: string | null
  correctGameDeveloper: string | null
  createdAt: Date
}

export interface GameSessionLookup {

  findGameSession(userId: string, challengeId: number): Promise<GameSessionRecord | null>
  findGameSessionById(sessionId: string, userId: string): Promise<GameSessionRecord | null>
  countGuessesBySession(gameSessionId: string): Promise<number>
}

export interface GameSessionStore extends GameSessionLookup {
  findLatestTierSession(gameSessionId: string): Promise<TierSessionRecord | null>
  createGameSession(data: {
    userId: string
    dailyChallengeId: number
    isCatchUp?: boolean
  }): Promise<{ session: GameSessionRecord; created: boolean }>
  findOrCreateActiveTierSession(
    data: { gameSessionId: string; tierId: number }
  ): Promise<TierSessionRecord | null>
  markRoundStarted(tierSessionId: string, position: number): Promise<number>
  withGameSessionLock<T>(gameSessionId: string, fn: () => Promise<T>): Promise<T>
  findTierSessionWithContext(tierSessionId: string): Promise<TierSessionWithContextRecord | null>
  completeGameSessionIfActive(
    gameSessionId: string,
    data: { totalScore: number; currentPosition: number }
  ): Promise<boolean>
  recordGuess(data: {
    gameSessionId: string
    tierSessionId: string
    screenshotId: number
    position: number
    guessedGameId: number | null
    guessedText: string
    isCorrect: boolean
    sessionElapsedMs: number
    scoreEarned: number
    letterPenalty: number
    streakBonus: number
    scoreBreakdown: GuessScoreItems | null
    tierScore: number
    correctAnswers: number
    wrongGuesses: number
    totalScore: number
    currentPosition: number
    isCompleted: boolean
    streakBonusTotal: number
  }): Promise<boolean>
  getCorrectAnswersCount(tierSessionId: string): Promise<number>
  getFirstTrySolvedPositions(tierSessionId: string): Promise<number[]>
  hasCorrectGuessForPosition(tierSessionId: string, position: number): Promise<boolean>
  hasWrongGuessForPosition(tierSessionId: string, position: number): Promise<boolean>
  countWrongGuessesForPosition(tierSessionId: string, position: number): Promise<number>
  getCorrectPositions(gameSessionId: string): Promise<number[]>
  findAchievementGuessData(gameSessionId: string): Promise<Array<{
    position: number
    isCorrect: boolean
    roundTimeTakenMs: number
    powerUpUsed: string | null
    screenshotId: number
  }>>
  findInProgressSessionsStartedBefore(cutoff: Date): Promise<GameSessionRecord[]>
}

export interface SessionHistoryQuery extends GameSessionLookup {
  findCompletedGameSessionById(sessionId: string): Promise<GameSessionRecord | null>
  findGuessesByGameSession(gameSessionId: string): Promise<GuessWithGameRecord[]>
  findUserGameHistory(userId: string): Promise<GameHistoryRecord[]>
  findMaxCompletedScore(userId: string): Promise<number>
}

export interface GameSessionEraser {
  deleteGameSession(userId: string, challengeId: number): Promise<boolean>
}

export interface PlayerActivityQuery {
  countDistinctDaysPlayed(userId: string): Promise<number>
}

export interface SessionRepository
  extends GameSessionStore,
    SessionHistoryQuery,
    GameSessionEraser,
    PlayerActivityQuery {}

export interface ScreenshotWithGameRecord {
  id: number
  game_id: number
  image_url: string
  thumbnail_url: string | null
  difficulty: number
  location_hint: string | null
  created_at: Date
  game_name: string
  game_slug: string
  cover_image_url: string | null
  game_aliases: string[] | null
  release_year: number | null
  metacritic: number | null
}

export interface ScreenshotRepository {
  findById(id: number): Promise<Screenshot | null>
  findByGameId(gameId: number): Promise<Screenshot[]>
  findWithGame(id: number): Promise<{
    screenshot: Screenshot
    gameName: string
    coverImageUrl?: string
    aliases: string[]
    releaseYear?: number
    metacritic?: number
  } | null>
  getGameByScreenshotId(
    screenshotId: number
  ): Promise<{
    publisher: string | null
    developer: string | null
    genres: string[] | null
  } | null>
  findAll(): Promise<ScreenshotWithGameRecord[]>
  create(data: {
    gameId: number
    imageUrl: string
    thumbnailUrl?: string
    difficulty: number
    locationHint?: string
  }): Promise<Screenshot>
  findRandomNotInTier(
    tierId: number,
    count: number,
    minMetacritic?: number
  ): Promise<Screenshot[]>
}

import type { CountryPlayerMonthStats } from '../services/country-leaderboard.js'
import type { SessionStandingCounts, StandingCounts } from '../services/leaderboard-standing.js'

import type {
  AchievementRow as AchievementRecord,
  UserAchievementRow as UserAchievementRecord,
  UserAchievementWithDetails as UserAchievementWithDetailsRecord,
} from '../types/achievement.types.js'
export type { AchievementRecord, UserAchievementRecord, UserAchievementWithDetailsRecord }

export interface AchievementLeaderboardEntry {
  userId: string
  username: string
  displayName: string
  avatarUrl: string | null
  avatarFrame: string | null
  totalPoints: number
  achievementCount: number
}

export interface AchievementCatalog {

  findAll(): Promise<AchievementRecord[]>
  findByKey(key: string): Promise<AchievementRecord | undefined>
  findByCategory(category: string): Promise<AchievementRecord[]>
}

export interface AchievementAwarding {
  awardAchievement(
    userId: string,
    achievementKey: string,
    progress?: number,
    progressMax?: number | null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    metadata?: Record<string, any> | null
  ): Promise<UserAchievementRecord>
  hasAchievement(userId: string, achievementKey: string): Promise<boolean>
  updateProgress(
    userId: string,
    achievementKey: string,
    progress: number,
    progressMax?: number | null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    metadata?: Record<string, any> | null
  ): Promise<UserAchievementRecord>
  getUserProgress(userId: string): Promise<Record<string, UserAchievementRecord>>
  findUserAchievements(userId: string): Promise<UserAchievementWithDetailsRecord[]>
  getUserStats(userId: string): Promise<{
    totalEarned: number
    totalPoints: number
    byCategory: Record<string, number>
    byTier: Record<number, number>
  }>
  getLeaderboard(limit?: number): Promise<AchievementLeaderboardEntry[]>
}

export interface AchievementStatistics {
  countCompletedGameSessions(userId: string): Promise<number>
  countStartedGameSessions(userId: string): Promise<number>
  countAllGuesses(userId: string): Promise<number>
  countCorrectGuesses(userId: string): Promise<number>
  countWrongGuesses(userId: string): Promise<number>
  countSpeedCorrectGuesses(userId: string, maxTimeMs: number): Promise<number>
  countHintFreeCompletedGames(userId: string): Promise<number>
  countSessionLetterReveals(gameSessionId: string): Promise<number>
  countGenreCorrectGuesses(userId: string, genre: string): Promise<number>
  countPerfectSessions(userId: string): Promise<number>
  findRecentGuessCorrectness(
    userId: string,
    limit: number
  ): Promise<Array<{ isCorrect: boolean; createdAt: Date }>>
  findChallengeUserRanking(
    challengeId: number,
    maxRank: number
  ): Promise<Array<{ userId: string; rank: number }>>
  getUserBestChallengeRank(userId: string): Promise<number | null>
}

export interface AchievementRepository
  extends AchievementCatalog,
    AchievementAwarding,
    AchievementStatistics {}

export interface UserLoginStreakRecord {
  id: number
  user_id: string
  current_login_streak: number
  longest_login_streak: number
  last_login_date: string | null
  last_claimed_date: string | null
  current_day_in_cycle: number
  created_at: Date
  updated_at: Date
}

export interface LoginRewardClaimRecord {
  id: number
  user_id: string
  reward_id: number
  day_number: number
  streak_at_claim: number
  claimed_at: Date
}

export interface DailyLoginRepository {
  getAllRewards(): Promise<DailyReward[]>
  getRewardForDay(dayNumber: number): Promise<DailyReward | null>
  getOrCreateUserStreak(userId: string): Promise<UserLoginStreakRecord>
  getUserStreak(userId: string): Promise<UserLoginStreakRecord | null>
  updateUserStreak(
    userId: string,
    data: {
      currentLoginStreak: number
      longestLoginStreak: number
      lastLoginDate: string
      currentDayInCycle: number
    }
  ): Promise<void>
  consumeFreezeAndUpdateStreak(
    userId: string,
    opts: {
      itemType: string
      itemKey: string
      streak: {
        currentLoginStreak: number
        longestLoginStreak: number
        lastLoginDate: string
        currentDayInCycle: number
      }
    }
  ): Promise<{ ok: true; freezesRemaining: number } | { ok: false }>
  claimDailyReward(input: {
    userId: string
    rewardId: number
    dayNumber: number
    streakAtClaim: number
    items: Array<{ itemType: string; itemKey: string; quantity: number }>
    points: number
  }): Promise<{ ok: true } | { ok: false; reason: 'ALREADY_CLAIMED' }>
  hasClaimedToday(userId: string): Promise<boolean>
  getClaimHistory(userId: string, limit?: number): Promise<LoginRewardClaimRecord[]>
}

export interface LeaderboardRepository {
  findByChallenge(challengeId: number, limit?: number): Promise<LeaderboardEntry[]>
  countStandingForScore(challengeId: number, score: number): Promise<StandingCounts>
  findSessionStandingCounts(sessionId: string, userId: string): Promise<SessionStandingCounts | null>
  countPlayersByChallenge(challengeId: number): Promise<number>
  countGuestPlayersByChallenge(challengeId: number): Promise<number>
  findByMonth(year: number, month: number, limit?: number): Promise<MonthlyLeaderboardEntry[]>
  findCountryPlayerStatsByMonth(year: number, month: number): Promise<CountryPlayerMonthStats[]>
}

export interface RewardRepository {
  grantAtomic(input: {
    userId: string
    source: string
    sourceRef: string
    payload: RewardGrantPayload
    autoUnlock: boolean
  }): Promise<{ wasNew: boolean; grant: RewardGrant }>
  findById(id: string, userId: string): Promise<RewardGrant | null>
  markUnlocked(id: string, userId: string): Promise<RewardGrant | null>
  markClaimed(id: string, userId: string): Promise<RewardGrant | null>
  unlockPendingByUserAndSource(userId: string, source: string): Promise<RewardGrant[]>
  listForUser(
    userId: string,
    options?: { onlyUnclaimed?: boolean; limit?: number }
  ): Promise<RewardGrant[]>
}

export interface PositionSecondChanceRow {
  id: number
  tier_session_id: string
  position: number
  consumed_at: Date
  applied_to_guess_id: number | null
}

export interface PositionSecondChanceRepository {
  activate(input: {
    userId: string
    tierSessionId: string
    position: number
  }): Promise<
    | { ok: true; row: PositionSecondChanceRow }
    | { ok: false; reason: 'ALREADY_ACTIVE' | 'NO_INVENTORY' }
  >
  findPending(
    tierSessionId: string,
    position: number
  ): Promise<PositionSecondChanceRow | null>
  markApplied(activationId: number, guessId: number | null): Promise<void>
}

export interface PositionLetterRevealRow {
  id: number
  tier_session_id: string
  position: number
  letters_revealed: number
  penalty_pct: number
  last_revealed_at: Date
  applied_to_guess_id: number | null
}

export interface PositionLetterRevealRepository {
  find(tierSessionId: string, position: number): Promise<PositionLetterRevealRow | null>
  recordReveal(input: {
    tierSessionId: string
    position: number
    addPenaltyPct: number
  }): Promise<PositionLetterRevealRow>
  findPending(tierSessionId: string, position: number): Promise<PositionLetterRevealRow | null>
  markApplied(revealId: number, guessId: number | null): Promise<void>
}

export interface InventoryRepository {
  getUserInventory(userId: string): Promise<UserInventory>
  getItem(
    userId: string,
    itemType: string,
    itemKey: string
  ): Promise<UserInventoryItem | null>
  addItems(
    userId: string,
    itemType: string,
    itemKey: string,
    quantity: number
  ): Promise<void>
  useItems(
    userId: string,
    itemType: string,
    itemKey: string,
    quantity?: number
  ): Promise<boolean>
  getItemQuantity(userId: string, itemType: string, itemKey: string): Promise<number>
  addMultipleItems(
    userId: string,
    items: Array<{ itemType: string; itemKey: string; quantity: number }>
  ): Promise<void>
}

export interface ChallengeRecord {
  id: number
  challenge_date: string
  created_at: Date
}

export interface TierRecord {
  id: number
  daily_challenge_id: number
  tier_number: number
  name: string
  time_limit_seconds: number
}

export interface TierScreenshotRecord {
  position: number
  bonus_multiplier: string
  screenshot_id: number
  image_url: string
}

export interface TierScreenshotWithGame {
  position: number
  screenshot: Screenshot
  game: Game
}

export interface DailyChallengeLookup {

  findById(id: number): Promise<ChallengeRecord | null>
  findByDate(date: string): Promise<ChallengeRecord | null>
}

export interface ChallengeContentQuery extends DailyChallengeLookup {
  findAll(): Promise<ChallengeRecord[]>
  findRecentChallenges(days: number): Promise<ChallengeRecord[]>
  findTiersByChallenge(challengeId: number): Promise<TierRecord[]>
  findTierById(tierId: number): Promise<TierRecord | null>
  findTierByNumber(challengeId: number, tierNumber: number): Promise<TierRecord | null>
  findScreenshotAtPosition(
    tierId: number,
    position: number
  ): Promise<TierScreenshotRecord | null>
  findTierScreenshots(tierId: number): Promise<Array<{ position: number; screenshot: Screenshot }>>
  findTierScreenshotsWithGames(
    tierId: number,
    positions: number[]
  ): Promise<TierScreenshotWithGame[]>
  findTierScreenshotsExcludingPositions(
    tierId: number,
    excludePositions: number[]
  ): Promise<TierScreenshotWithGame[]>
}

export interface ChallengeBuilder {
  create(challengeDate: string): Promise<ChallengeRecord>
  createTier(data: {
    dailyChallengeId: number
    tierNumber: number
    name: string
    timeLimitSeconds: number
  }): Promise<TierRecord>
  createTierScreenshots(tierId: number, screenshotIds: number[]): Promise<void>
  ensureDailyChallenge(data: {
    challengeDate: string
    tierName: string
    timeLimitSeconds: number
    screenshotIds: number[]
  }): Promise<{ challengeId: number }>
  deleteTierScreenshots(tierId: number): Promise<number>
}

export interface ChallengeRepository extends ChallengeContentQuery, ChallengeBuilder {}

export interface ImportStateRepository {
  create(data: {
    importType?: string
    batchSize?: number
    minMetacritic?: number
    screenshotsPerGame?: number
  }): Promise<ImportState>
  findById(id: number): Promise<ImportState | null>
  findActive(): Promise<ImportState | null>
  findActiveByType(importType: string): Promise<ImportState | null>
  findAll(options?: { limit?: number; offset?: number }): Promise<ImportState[]>
  update(
    id: number,
    data: Partial<{
      status: ImportStatus
      totalGamesAvailable: number
      totalBatchesEstimated: number
      startedAt: Date
      pausedAt: Date
      resumedAt: Date
      completedAt: Date
    }>
  ): Promise<ImportState | null>
  updateProgress(
    id: number,
    progress: {
      currentPage?: number
      lastProcessedOffset?: number
      gamesProcessed?: number
      gamesImported?: number
      gamesSkipped?: number
      screenshotsDownloaded?: number
      failedCount?: number
      currentBatch?: number
    }
  ): Promise<ImportState | null>
  setStatus(id: number, status: ImportStatus): Promise<ImportState | null>
  delete(id: number): Promise<void>
}

export type FunnelEventName =
  | 'session_started'
  | 'guess_submitted'
  | 'session_completed'
  | 'session_abandoned'
  | 'letter_revealed'

export interface FunnelEventInput {
  eventName: FunnelEventName
  userId?: string | null
  sessionId?: string | null
  payload?: Record<string, unknown>
}

export interface FunnelEventRepository {
  record(event: FunnelEventInput): Promise<void>
}

export interface GeoMapRepository {
  findById(id: number): Promise<GeoMap | null>
  findActiveByGameId(gameId: number): Promise<GeoMap | null>
  findFirstEnabledByGameId(gameId: number): Promise<GeoMap | null>
  findCaptureDefaultByGameId(gameId: number): Promise<GeoMap | null>
  listByGameId(
    gameId: number,
  ): Promise<Array<GeoMap & { isActive: boolean }>>
  listEnabledByGameId(gameId: number): Promise<GeoMap[]>
  findEnabledById(gameId: number, mapId: number): Promise<GeoMap | null>
}

export interface GeoScreenshotRepository {
  findCandidateById(id: number): Promise<GeoScreenshotCandidate | null>
  isCandidateOpen(id: number): Promise<boolean>
  findRandomUnlabeledForGame(
    gameId: number,
    userId: string,
  ): Promise<GeoScreenshotCandidate | null>
  incrementPinCount(candidateId: number): Promise<number>
  setCandidateStatus(
    candidateId: number,
    status: 'pending' | 'collecting' | 'promoted' | 'rejected',
  ): Promise<void>
  findMetaByCandidateId(candidateId: number): Promise<GeoScreenshotMeta | null>
  findMetaById(id: number): Promise<GeoScreenshotMeta | null>
  promoteCandidateToMeta(data: {
    candidateId: number
    geoMapId: number
    canonicalX: number
    canonicalY: number
    confidence: number
    consensusVersion: number
    promotedVia: 'consensus' | 'admin' | 'agent_override'
    promotedBy?: string | null
  }): Promise<GeoScreenshotMeta>
  countPromotedForGame(gameId: number): Promise<number>
  pickRandomPromotedForGame(
    gameId: number,
    geoMapId?: number,
    excludeMetaIds?: number[],
  ): Promise<GeoScreenshotMeta | null>
  listPlayableGames(): Promise<
    Array<{
      id: number
      name: string
      coverImageUrl: string | null
      mapCount: number
      screenshotCount: number
    }>
  >
}

export interface GeoChallengeRepository {
  findByDate(date: string, tier?: number): Promise<GeoChallenge | null>
  findCurrent(tier?: number): Promise<GeoChallenge | null>
  listRecent(days: number): Promise<GeoChallenge[]>
  listRecentWithStatus(days: number, userId?: string): Promise<GeoChallengeWithStatus[]>
  create(data: {
    challengeDate: string
    geoScreenshotMetaId: number
    tier?: number
  }): Promise<GeoChallenge>
  setCurrent(args: { challengeId: number; tier?: number }): Promise<void>
  findGuess(
    userId: string,
    challengeId: number,
  ): Promise<{
    id: number
    user_id: string
    geo_challenge_id: number
    x: number
    y: number
    distance: number
    score: number
    score_version: number
    duration_ms: number | null
    is_skip: boolean
    created_at: Date
  } | null>
  recordGuess(data: {
    userId: string
    geoChallengeId: number
    guess: GeoPoint
    distance: number
    score: number
    scoreVersion: number
    durationMs?: number
    geoMapIdPicked?: number | null
    wrongMap?: boolean
  }): Promise<GeoGuessResult>
  recordSkip(data: { userId: string; geoChallengeId: number }): Promise<void>
  upsertDaily(args: { challengeDate: string; userId: string; score: number }): Promise<void>
  upsertMonthly(args: { period: string; userId: string; scoreDelta: number }): Promise<void>
  topDaily(challengeDate: string, limit?: number): Promise<GeoLeaderboardEntry[]>
  topMonthly(period: string, limit?: number): Promise<GeoLeaderboardEntry[]>
  getChallengeStats(
    challengeId: number,
  ): Promise<{ averageScore: number; playerCount: number }>
}

export interface GeoPinRepository {
  submit(data: {
    userId: string
    geoScreenshotCandidateId: number
    pin: GeoPoint
    confidence?: GeoPinConfidence
    isAnonymous?: boolean
  }): Promise<GeoPinSubmission | null>
  listByCandidate(candidateId: number): Promise<GeoPinSubmission[]>
  countByUserInWindow(userId: string, windowSeconds: number): Promise<number>
  userRejectionRatio7d(userId: string): Promise<{ submitted: number; rejected: number }>
}

export interface GeoConsensusSettlement {
  geoScreenshotCandidateId: number
  decisions: Array<{ pinId: number; status: GeoPinStatus; distanceFromCentroid: number }>
  contributors: Array<{
    userId: string
    submitted: number
    accepted: number
    rejected: number
    grants: Array<{ itemType: string; itemKey: string; quantity: number }>
  }>
  promotion: {
    geoMapId: number
    canonical: GeoPoint
    confidence: number
    consensusVersion: number
  } | null
}

export interface GeoConsensusRepository {
  settle(settlement: GeoConsensusSettlement): Promise<boolean>
}

export interface GeoContributorRepository {
  getStats(userId: string): Promise<GeoContributorStats | null>
  setTier(userId: string, tier: GeoContributorTier): Promise<void>
  setShadowBanned(userId: string, shadowBanned: boolean): Promise<void>
  listThresholds(): Promise<GeoContributorTierThreshold[]>
}

export interface WebhookSubscriptionRecord {
  id: number
}

export interface WebhookDeliveryRecord {
  id: number
}

export interface WebhookRepository {
  findActiveByUserAndEvent(
    userId: string,
    event: PublicEventType,
  ): Promise<WebhookSubscriptionRecord[]>
}

export interface WebhookDeliveryRepository {
  enqueue(params: {
    webhookId: number
    eventId: string
    eventType: PublicEventType
    payload: Record<string, unknown>
  }): Promise<WebhookDeliveryRecord | null>
}

export interface BillingUserRepository {
  getSupporterLifetimeAt(userId: string): Promise<Date | null>
  getStripeCustomerId(userId: string): Promise<string | null>
  setStripeCustomerId(userId: string, customerId: string): Promise<void>
  findByStripeCustomerId(customerId: string): Promise<{ id: string; email: string } | null>
}

export interface BillingSubscriptionRecord {
  stripe_price_id: string
  status: SubscriptionStatus
  current_period_end: Date | null
  cancel_at_period_end: boolean
}

export interface BillingSubscriptionRepository {
  findActiveByUserId(userId: string): Promise<BillingSubscriptionRecord | null>
}
