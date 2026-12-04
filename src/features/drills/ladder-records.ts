import { createContext, use } from 'react'
import { z } from 'zod'

import { defineKvKey, kvRepo, type KvRepository } from '@/data'
import { domainError, err, now, ok, TimestampSchema, type Result, type Timestamp } from '@/domain'

import { LADDER_RUNGS, type LadderRung } from './ladder-rungs'

/**
 * What the ladder remembers: for each rung, how many times it was tried and when the
 * learner first said they held the whole line. Nothing else is shown as progress.
 */
export const LadderRecordSchema = z.object({
  attempts: z.number().int().nonnegative(),
  /** When the learner first confirmed they saw the move; `null` until they do. */
  climbedAt: TimestampSchema.nullable(),
})
export type LadderRecord = z.infer<typeof LadderRecordSchema>

export const LadderRecordsSchema = z.record(z.string(), LadderRecordSchema)
export type LadderRecords = z.infer<typeof LadderRecordsSchema>

export const LADDER_RECORDS_KEY = defineKvKey('drills:ladder', LadderRecordsSchema)

export function isClimbed(records: LadderRecords, id: string): boolean {
  return (records[id]?.climbedAt ?? null) !== null
}

export function climbedCount(records: LadderRecords): number {
  return LADDER_RUNGS.filter((rung) => isClimbed(records, rung.id)).length
}

/** The deepest line the learner has held, 0 before the first rung. */
export function deepestClimbed(records: LadderRecords): number {
  return Math.max(0, ...LADDER_RUNGS.filter((r) => isClimbed(records, r.id)).map((r) => r.depth))
}

/** The first rung not yet climbed, or `undefined` when the ladder is done. */
export function nextRung(records: LadderRecords): LadderRung | undefined {
  return LADDER_RUNGS.find((rung) => !isClimbed(records, rung.id))
}

/** A rung opens once the one below it is climbed; the first is always open. */
export function isRungOpen(records: LadderRecords, index: number): boolean {
  const rung = LADDER_RUNGS[index]
  if (rung === undefined) return false
  if (index === 0 || isClimbed(records, rung.id)) return true
  const below = LADDER_RUNGS[index - 1]
  return below !== undefined && isClimbed(records, below.id)
}

export interface LadderRecordsPort {
  read: () => Promise<Result<LadderRecords>>
  /** `saw` is the learner's own answer to "did you see it?". Resolves to the whole table. */
  record: (rungId: string, saw: boolean) => Promise<Result<LadderRecords>>
}

function failure(where: string, cause: unknown): Result<never> {
  const message = cause instanceof Error ? cause.message : 'The ladder could not be reached'
  return err(domainError('io', message, { where, cause }))
}

export function createLadderRecordsPort(
  kv: KvRepository,
  clock: () => Timestamp = now,
): LadderRecordsPort {
  return {
    read: async () => {
      try {
        return ok(await kv.getOr(LADDER_RECORDS_KEY, {}))
      } catch (cause: unknown) {
        return failure('ladder: read', cause)
      }
    },
    record: async (rungId, saw) => {
      try {
        return await kv.update(LADDER_RECORDS_KEY, (current) => {
          const table = current ?? {}
          const before = table[rungId] ?? { attempts: 0, climbedAt: null }
          return {
            ...table,
            [rungId]: {
              attempts: before.attempts + 1,
              climbedAt: before.climbedAt ?? (saw ? clock() : null),
            },
          }
        })
      } catch (cause: unknown) {
        return failure('ladder: record', cause)
      }
    },
  }
}

export const defaultLadderRecords: LadderRecordsPort = createLadderRecordsPort(kvRepo)

export const LadderRecordsContext = createContext<LadderRecordsPort>(defaultLadderRecords)

export function useLadderRecords(): LadderRecordsPort {
  return use(LadderRecordsContext)
}
