import { applyMove, createGame } from '@/chess'
import { domainError, err, ok, type EngineScore, type Result, type San, type Uci } from '@/domain'
import type { Engine } from '@/engine'

import {
  collectResults,
  legalMovesOf,
  multiPvFor,
  scoreBeforeMove,
  THINK_DEPTH,
  unscoredCandidates,
  withExtraMove,
  type Candidate,
  type ThinkResults,
  type ThinkState,
} from './model'

export interface CheckProgress {
  /** Depth the search has reached so far. */
  readonly depth: number
  readonly target: number
}

export interface RunCheckOptions {
  readonly engine: Engine
  readonly state: ThinkState
  readonly signal: AbortSignal
  readonly onProgress?: ((progress: CheckProgress) => void) | undefined
}

/** What the user reads when a check fails. Plain, and says what to do. */
export const CHECK_FAILED = 'The engine could not finish this check. Try again.'
export const CHECK_ABORTED = 'Check cancelled.'

const failed = (message: string) => err(domainError('engine', message, { where: 'think.check' }))

interface ScoredMove {
  readonly uci: Uci
  readonly san: San
  readonly score: EngineScore
  readonly pv: readonly Uci[]
}

/**
 * Checks every candidate with one search: MultiPV set to the number of legal moves
 * (capped at 64), so each candidate's score and its rank among all moves come from
 * the same search at the same depth.
 *
 * In the rare position with more than 64 legal moves a candidate can fall outside
 * the lines. Only then is that one candidate scored on its own, from the position
 * after it, and it gets no rank.
 */
export async function runThinkCheck({
  engine,
  state,
  signal,
  onProgress,
}: RunCheckOptions): Promise<Result<ThinkResults>> {
  const legal = legalMovesOf(state.fen)
  if (legal.length === 0) return failed('There are no legal moves in this position.')

  const search = engine.analyse(state.fen, {
    multiPv: multiPvFor(legal.length),
    depth: THINK_DEPTH,
    lane: 'interactive',
    signal,
  })

  let next = await search.next()
  while (next.done !== true) {
    if (signal.aborted) {
      await search.return(failed(CHECK_ABORTED))
      return failed(CHECK_ABORTED)
    }
    const depth = next.value[0]?.depth ?? 0
    onProgress?.({ depth: Math.min(depth, THINK_DEPTH), target: THINK_DEPTH })
    next = await search.next()
  }
  if (signal.aborted) return failed(CHECK_ABORTED)

  const final = next.value
  if (!final.ok) return failed(CHECK_FAILED)

  let results = collectResults(state.fen, final.value.lines, final.value.depth)
  if (results.moves.length === 0) return failed(CHECK_FAILED)

  for (const candidate of unscoredCandidates(state, results)) {
    const scored = await scoreAlone(engine, state, candidate, signal)
    // Read through a call: the compiler narrows `signal.aborted` and forgets the await.
    if (isAborted(signal)) return failed(CHECK_ABORTED)
    if (!scored.ok) return failed(CHECK_FAILED)
    results = withExtraMove(results, scored.value)
  }
  return ok(results)
}

const isAborted = (signal: AbortSignal): boolean => signal.aborted

/** Scores one move from the position after it, for a candidate the ranked lines missed. */
async function scoreAlone(
  engine: Engine,
  state: ThinkState,
  candidate: Candidate,
  signal: AbortSignal,
): Promise<Result<ScoredMove>> {
  const game = createGame(state.fen)
  if (!game.ok) return err(game.error)
  const after = applyMove(game.value, candidate.uci)
  if (!after.ok) return err(after.error)
  const base = { uci: candidate.uci, san: candidate.san, pv: [candidate.uci] }
  if (after.value.status.kind === 'checkmate')
    return ok({ ...base, score: { kind: 'mate', moves: 1 } })
  if (after.value.status.kind === 'draw') return ok({ ...base, score: { kind: 'cp', value: 0 } })

  const evaluation = await engine.evaluate(after.value.fen, {
    depth: THINK_DEPTH - 1,
    lane: 'interactive',
    signal,
  })
  if (!evaluation.ok) return err(evaluation.error)
  return ok({
    ...base,
    score: scoreBeforeMove(evaluation.value.score),
    pv: [candidate.uci, ...(evaluation.value.lines[0]?.pv ?? [])],
  })
}
