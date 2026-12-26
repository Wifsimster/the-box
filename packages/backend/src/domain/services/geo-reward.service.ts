import type { DomainLogger } from '../ports/logger.js'
import type {
  GeoConsensusRepository,
  GeoConsensusSettlement,
  GeoContributorRepository,
  GeoPinRepository,
} from '../ports/repositories.js'
import type {
  GeoConsensusDecision,
  GeoConsensusResult,
  GeoRewardGrant,
} from './geo-consensus.service.js'
import { grantsForAcceptedPin } from './geo-consensus.service.js'

export interface GeoRewardSummary {
  userId: string
  geoScreenshotCandidateId: number
  grants: GeoRewardGrant[]
  newAcceptedCount: number
}

export interface GeoRewardService {
  applyConsensus(args: {
    geoScreenshotCandidateId: number
    geoMapId: number
    result: GeoConsensusResult
    pinOwners: Map<number, string>
  }): Promise<GeoRewardSummary[]>
}

export interface GeoRewardServiceDeps {
  logger: DomainLogger
  geoConsensusRepository: GeoConsensusRepository
  geoPinRepository: GeoPinRepository
  geoContributorRepository: GeoContributorRepository
}

export const SHADOW_BAN_REJECTION_RATIO = 0.6
export const SHADOW_BAN_MIN_SUBMISSIONS = 10

export function createGeoRewardService(deps: GeoRewardServiceDeps): GeoRewardService {
  const { geoConsensusRepository, geoPinRepository, geoContributorRepository } = deps
  const log = deps.logger.child({ service: 'geo-reward' })

  return {
    async applyConsensus({ geoScreenshotCandidateId, geoMapId, result, pinOwners }) {
      log.info(
        {
          candidateId: geoScreenshotCandidateId,
          accepted: result.acceptedCount,
          rejected: result.rejectedCount,
          promote: result.promote,
        },
        'applyConsensus',
      )

      const perUser = aggregatePerUser(result.decisions, pinOwners)
      const summaries: GeoRewardSummary[] = []
      const contributors: GeoConsensusSettlement['contributors'] = []
      for (const [userId, counts] of perUser) {
        const stats = await geoContributorRepository.getStats(userId)
        const newAcceptedCount = (stats?.totalAccepted ?? 0) + counts.accepted
        const grants: GeoRewardGrant[] = stats?.shadowBanned
          ? []
          : counts.acceptedDecisions.flatMap((d) =>
              grantsForAcceptedPin({
                distanceFromCentroid: d.distanceFromCentroid,
                sigmaX: result.sigmaX,
                sigmaY: result.sigmaY,
                userAcceptedCountAfterThis: newAcceptedCount,
              }),
            )
        contributors.push({
          userId,
          submitted: counts.submitted,
          accepted: counts.accepted,
          rejected: counts.rejected,
          grants,
        })
        if (stats?.shadowBanned) {
          log.info({ userId }, 'skip rewards — shadow banned')
        } else if (counts.accepted > 0) {
          summaries.push({ userId, geoScreenshotCandidateId, grants, newAcceptedCount })
        }
      }

      const settled = await geoConsensusRepository.settle({
        geoScreenshotCandidateId,
        decisions: result.decisions,
        contributors,
        promotion: result.promote
          ? {
              geoMapId,
              canonical: result.centroid,
              confidence: result.confidence,
              consensusVersion: result.version,
            }
          : null,
      })
      if (!settled) return []

      for (const userId of perUser.keys()) {
        const { submitted, rejected } = await geoPinRepository.userRejectionRatio7d(userId)
        if (submitted >= SHADOW_BAN_MIN_SUBMISSIONS) {
          const ratio = rejected / submitted
          if (ratio > SHADOW_BAN_REJECTION_RATIO) {
            await geoContributorRepository.setShadowBanned(userId, true)
          }
        }
      }

      return summaries
    },
  }
}

interface UserCounts {
  submitted: number
  accepted: number
  rejected: number
  acceptedDecisions: GeoConsensusDecision[]
}

function aggregatePerUser(
  decisions: GeoConsensusDecision[],
  pinOwners: Map<number, string>,
): Map<string, UserCounts> {
  const out = new Map<string, UserCounts>()

  for (const d of decisions) {
    const userId = pinOwners.get(d.pinId)
    if (!userId) continue

    let counts = out.get(userId)
    if (!counts) {
      counts = { submitted: 0, accepted: 0, rejected: 0, acceptedDecisions: [] }
      out.set(userId, counts)
    }
    counts.submitted++
    if (d.status === 'accepted') {
      counts.accepted++
      counts.acceptedDecisions.push(d)
    } else if (d.status === 'rejected') {
      counts.rejected++
    }
  }

  return out
}
