import type { Color } from '@/domain'

/** The pieces that can be taken, in the order a captured row shows them. */
export type CapturedRole = 'P' | 'N' | 'B' | 'R' | 'Q'

const ROLES: readonly CapturedRole[] = ['P', 'N', 'B', 'R', 'Q']
const START: Readonly<Record<CapturedRole, number>> = { P: 8, N: 2, B: 2, R: 2, Q: 1 }
const VALUE: Readonly<Record<CapturedRole, number>> = { P: 1, N: 3, B: 3, R: 5, Q: 9 }

export interface SideMaterial {
  /** Enemy pieces this side has taken, cheapest first. */
  readonly captured: readonly CapturedRole[]
  /** How many points this side is ahead; 0 when level or behind. */
  readonly lead: number
}

export type Material = Readonly<Record<Color, SideMaterial>>

/**
 * Captures and the points lead, read from a FEN's placement alone. A promoted pawn
 * counts as the piece it became, so the lead stays right; the captured row cannot
 * tell a promotion from a capture and so never shows more pieces than a side started with.
 */
export function materialOf(fen: string): Material {
  const placement = fen.split(' ')[0] ?? ''
  const count: Record<Color, Record<CapturedRole, number>> = {
    white: { P: 0, N: 0, B: 0, R: 0, Q: 0 },
    black: { P: 0, N: 0, B: 0, R: 0, Q: 0 },
  }
  for (const char of placement) {
    const role = char.toUpperCase() as CapturedRole
    if (!ROLES.includes(role)) continue
    count[char === role ? 'white' : 'black'][role] += 1
  }

  const points = (color: Color): number =>
    ROLES.reduce((sum, role) => sum + count[color][role] * VALUE[role], 0)
  const takenFrom = (color: Color): CapturedRole[] =>
    ROLES.flatMap((role) =>
      Array.from({ length: Math.max(START[role] - count[color][role], 0) }, () => role),
    )

  const diff = points('white') - points('black')
  return {
    white: { captured: takenFrom('black'), lead: Math.max(diff, 0) },
    black: { captured: takenFrom('white'), lead: Math.max(-diff, 0) },
  }
}
