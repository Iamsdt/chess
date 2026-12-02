import type { MistakeEntry } from '@/domain'
import { scoreBeforeMove } from '@/think'

/**
 * What the move cost, in pawns, from the stored engine scores: the evaluation before the
 * move minus the evaluation after it, both from the mover's side. `null` when either side
 * is a mate score, where a pawn count would be a made-up number.
 */
export function costInPawns(mistake: MistakeEntry): number | null {
  const before = mistake.evalBefore
  const after = scoreBeforeMove(mistake.evalAfter)
  if (before.kind !== 'cp' || after.kind !== 'cp') return null
  return Math.max(0, (before.value - after.value) / 100)
}
