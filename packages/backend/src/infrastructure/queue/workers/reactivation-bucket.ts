import { createHash } from 'crypto'

export const HOLDOUT_PERCENT = 10

export function reactivationBucket(userId: string): number {
    const digest = createHash('sha256').update(userId).digest()
    const n = digest.readUInt32BE(0)
    return n % 100
}

export function isHoldoutUser(userId: string): boolean {
    return reactivationBucket(userId) < HOLDOUT_PERCENT
}

export function remainingDailyEmails(configured: string, sentToday: number): number {
    const cap = Number(configured)
    if (!Number.isInteger(cap) || cap <= 0) return 0
    return Math.max(0, cap - sentToday)
}
