import { applyMove, createGame, fullmoveNumberOf, legalMoves, type LegalMove } from '@/chess'
import type {
  Color,
  EngineLine,
  EngineScore,
  Fen,
  PromotionPiece,
  San,
  Square,
  Uci,
} from '@/domain'

/**
 * Think: the pure model.
 *
 * The user lists up to four candidate moves, guesses how each one ends for the side to
 * move, then checks with the engine. Nothing here touches React or the engine: the
 * hook (`use-think.ts`) owns the async search and feeds its lines in through
 * `collectResults` and `reveal`.
 *
 * A candidate is never played. The model keeps the position it was opened on and only
 * ever reads it.
 *
 * Every number follows `prototype/redesign.html` (`verdictOf`, `pov`, `rankOf`).
 */

export const MAX_CANDIDATES = 4
/** At or above this (centipawns, from the mover's side) a line ends "good". */
export const GOOD_CP = 75
/** At or below this a line ends "bad". Between the two it is "equal". */
export const BAD_CP = -50
/** A mate scores ±(MATE_CP − distance), so a faster mate always outranks a slower one. */
export const MATE_CP = 10_000
/** One engine line per legal move, up to this many; enough for almost every position. */
export const MULTI_PV_CAP = 64
export const THINK_DEPTH = 14

export const CANDIDATE_LETTERS = ['A', 'B', 'C', 'D'] as const
export type CandidateLetter = (typeof CANDIDATE_LETTERS)[number]
export const CANDIDATE_KINDS = ['cand-a', 'cand-b', 'cand-c', 'cand-d'] as const
export type CandidateKind = (typeof CANDIDATE_KINDS)[number]

export const VERDICTS = ['good', 'equal', 'bad'] as const
export type Verdict = (typeof VERDICTS)[number]

export interface Candidate {
  readonly san: San
  readonly uci: Uci
  readonly from: Square
  readonly to: Square
  /** The user's guess. `null` only for the engine's move added for comparison. */
  readonly pred: Verdict | null
}

/** What the engine said about one move from the Think position. */
export interface MoveEval {
  readonly uci: Uci
  readonly san: San
  /** From the mover's side: the side to move in the Think position. */
  readonly score: EngineScore
  /** `score` as one number, mates folded in (see `povCp`). */
  readonly cp: number
  /** The line, starting with the move itself. */
  readonly pv: readonly Uci[]
  /** 1-based among every move the engine ranked; `null` when it fell outside the lines asked for. */
  readonly rank: number | null
}

export interface ThinkResults {
  /** Ranked moves best first, then any candidate scored on its own afterwards. */
  readonly moves: readonly MoveEval[]
  /** Legal moves in the position. */
  readonly total: number
  readonly depth: number
}

export type ThinkStage = 'pick' | 'reveal'

export interface ThinkState {
  readonly fen: Fen
  readonly color: Color
  readonly stage: ThinkStage
  readonly candidates: readonly Candidate[]
  readonly results: ThinkResults | null
  /** Which candidate's line the reveal shows. */
  readonly selected: number
  /** How far into that line: 0 is the Think position itself. */
  readonly ply: number
}

export interface BoardMoveInput {
  readonly from: Square
  readonly to: Square
  readonly promotion?: PromotionPiece | undefined
}

/** `null` for a FEN the rules layer refuses. */
export function createThink(fen: Fen): ThinkState | null {
  const game = createGame(fen)
  if (!game.ok) return null
  return {
    fen: game.value.fen,
    color: game.value.turn,
    stage: 'pick',
    candidates: [],
    results: null,
    selected: 0,
    ply: 0,
  }
}

export function legalMovesOf(fen: Fen): readonly LegalMove[] {
  const game = createGame(fen)
  return game.ok ? legalMoves(game.value) : []
}

/** How many engine lines one check asks for. */
export function multiPvFor(legalCount: number): number {
  return Math.max(1, Math.min(legalCount, MULTI_PV_CAP))
}

function findLegal(fen: Fen, move: BoardMoveInput | Uci): LegalMove | undefined {
  const legal = legalMovesOf(fen)
  if (typeof move === 'string') return legal.find((m) => m.uci === move)
  return legal.find(
    (m) =>
      m.from === move.from &&
      m.to === move.to &&
      // A promotion without a piece named is a queen, as everywhere else on the board.
      (m.promotion === undefined || m.promotion === (move.promotion ?? 'q')),
  )
}

/** Adds a candidate in the pick stage. Duplicates, a fifth move and illegal input are ignored. */
export function addCandidate(state: ThinkState, move: BoardMoveInput | Uci): ThinkState {
  if (state.stage !== 'pick' || state.candidates.length >= MAX_CANDIDATES) return state
  const legal = findLegal(state.fen, move)
  if (legal === undefined) return state
  if (state.candidates.some((c) => c.uci === legal.uci)) return state
  const candidate: Candidate = {
    san: legal.san,
    uci: legal.uci,
    from: legal.from,
    to: legal.to,
    pred: null,
  }
  return { ...state, candidates: [...state.candidates, candidate] }
}

export function removeCandidate(state: ThinkState, index: number): ThinkState {
  if (state.stage !== 'pick') return state
  return { ...state, candidates: state.candidates.filter((_, i) => i !== index) }
}

/** Sets a guess; picking the same guess again clears it, since guessing is optional. */
export function predict(state: ThinkState, index: number, pred: Verdict): ThinkState {
  if (state.stage !== 'pick' || index < 0 || index >= state.candidates.length) return state
  return {
    ...state,
    candidates: state.candidates.map((c, i) =>
      i === index ? { ...c, pred: c.pred === pred ? null : pred } : c,
    ),
  }
}

/** "Check with engine" waits for at least one candidate. Guesses are optional. */
export function canCheck(state: ThinkState): boolean {
  return state.stage === 'pick' && state.candidates.length > 0
}

/** Why the check button is disabled, or that it is ready (and whether guesses are missing). */
export function pickReason(state: ThinkState): string {
  if (state.candidates.length === 0) return 'Add at least one candidate.'
  const n = state.candidates.length
  const ready = `${String(n)} line${n === 1 ? '' : 's'} ready.`
  return state.candidates.every((c) => c.pred !== null)
    ? ready
    : `${ready} Guess first to test yourself.`
}

/**
 * One number per score, from the mover's side: centipawns as they are, and a mate as
 * ±(MATE_CP − distance). `mate 0` means the side to move is already mated.
 */
export function povCp(score: EngineScore): number {
  if (score.kind === 'cp') return score.value
  if (score.moves === 0) return -MATE_CP
  return score.moves > 0 ? MATE_CP - score.moves : -MATE_CP - score.moves
}

export function verdictOf(cp: number): Verdict {
  if (cp >= GOOD_CP) return 'good'
  if (cp <= BAD_CP) return 'bad'
  return 'equal'
}

/**
 * The score of a move, from the mover's side, given the engine's score of the position
 * *after* it (which is from the opponent's side).
 *
 * A mate distance counts the mover's own moves, so a mate the opponent suffers after
 * this move is one move further from the position before it.
 */
export function scoreBeforeMove(after: EngineScore): EngineScore {
  if (after.kind === 'cp') return { kind: 'cp', value: -after.value }
  if (after.moves <= 0) return { kind: 'mate', moves: -after.moves + 1 }
  return { kind: 'mate', moves: -after.moves }
}

/**
 * Turns the engine's MultiPV lines into one entry per move, best first.
 *
 * Each line's first move is the move it scores. Lines are sorted by score rather than
 * trusted in `multipv` order, because a search stopped early can leave them unsorted.
 */
export function collectResults(
  fen: Fen,
  lines: readonly EngineLine[],
  depth: number,
): ThinkResults {
  const legal = legalMovesOf(fen)
  const byUci = new Map(legal.map((m) => [m.uci as string, m]))
  const seen = new Set<string>()
  const scored: Omit<MoveEval, 'rank'>[] = []
  for (const line of lines) {
    const first = line.pv[0]
    if (first === undefined || seen.has(first)) continue
    const move = byUci.get(first)
    if (move === undefined) continue
    seen.add(first)
    scored.push({
      uci: move.uci,
      san: move.san,
      score: line.score,
      cp: povCp(line.score),
      pv: line.pv,
    })
  }
  scored.sort((a, b) => b.cp - a.cp)
  return {
    moves: scored.map((m, i) => ({ ...m, rank: i + 1 })),
    total: legal.length,
    depth,
  }
}

/** Adds a move scored on its own (outside the ranked lines). */
export function withExtraMove(
  results: ThinkResults,
  move: {
    readonly uci: Uci
    readonly san: San
    readonly score: EngineScore
    readonly pv: readonly Uci[]
  },
): ThinkResults {
  if (results.moves.some((m) => m.uci === move.uci)) return results
  return {
    ...results,
    moves: [...results.moves, { ...move, cp: povCp(move.score), rank: null }],
  }
}

/** Candidates the ranked lines did not cover, which the hook scores one by one. */
export function unscoredCandidates(state: ThinkState, results: ThinkResults): readonly Candidate[] {
  return state.candidates.filter((c) => !results.moves.some((m) => m.uci === c.uci))
}

export function reveal(state: ThinkState, results: ThinkResults): ThinkState {
  if (state.stage !== 'pick') return state
  return { ...state, stage: 'reveal', results, selected: 0, ply: 0 }
}

export function resultFor(state: ThinkState, uci: Uci): MoveEval | undefined {
  return state.results?.moves.find((m) => m.uci === uci)
}

export function engineBest(state: ThinkState): MoveEval | null {
  const first = state.results?.moves[0]
  return first?.rank === 1 ? first : null
}

/** True when the reveal should offer the engine's first choice for comparison. */
export function missedBest(state: ThinkState): boolean {
  const best = engineBest(state)
  return best !== null && !state.candidates.some((c) => c.uci === best.uci)
}

/** Adds the engine's first choice as the next letter, unguessed, and shows its line. */
export function addEngineBest(state: ThinkState): ThinkState {
  const best = engineBest(state)
  if (state.stage !== 'reveal' || best === null || !missedBest(state)) return state
  if (state.candidates.length >= MAX_CANDIDATES) return state
  const legal = findLegal(state.fen, best.uci)
  if (legal === undefined) return state
  const candidates = [
    ...state.candidates,
    { san: legal.san, uci: legal.uci, from: legal.from, to: legal.to, pred: null },
  ]
  return { ...state, candidates, selected: candidates.length - 1, ply: 0 }
}

export function verdictFor(state: ThinkState, candidate: Candidate): Verdict | null {
  const result = resultFor(state, candidate.uci)
  return result === undefined ? null : verdictOf(result.cp)
}

/** "Guesses right x/n": only candidates the user actually guessed count. */
export function guessesRight(state: ThinkState): {
  readonly right: number
  readonly total: number
} {
  const guessed = state.candidates.filter((c) => c.pred !== null)
  const right = guessed.filter((c) => verdictFor(state, c) === c.pred).length
  return { right, total: guessed.length }
}

export function select(state: ThinkState, index: number): ThinkState {
  if (state.stage !== 'reveal' || index < 0 || index >= state.candidates.length) return state
  return { ...state, selected: index, ply: 0 }
}

export type StepTarget = 'first' | 'prev' | 'next' | 'last' | number

/** Moves along the selected line; 0 is the Think position, `pv.length` its last move. */
export function step(state: ThinkState, target: StepTarget): ThinkState {
  if (state.stage !== 'reveal') return state
  const candidate = state.candidates[state.selected]
  const result = candidate === undefined ? undefined : resultFor(state, candidate.uci)
  const last = result?.pv.length ?? 0
  const wanted =
    target === 'first'
      ? 0
      : target === 'last'
        ? last
        : target === 'prev'
          ? state.ply - 1
          : target === 'next'
            ? state.ply + 1
            : target
  const ply = Math.max(0, Math.min(last, wanted))
  return ply === state.ply ? state : { ...state, ply }
}

/** Back to an empty pick on the same position. */
export function restart(state: ThinkState): ThinkState {
  return { ...state, stage: 'pick', candidates: [], results: null, selected: 0, ply: 0 }
}

export interface LinePosition {
  readonly fen: Fen
  readonly last: { readonly from: Square; readonly to: Square } | null
  readonly san: San | null
}

/** Every position along a line, starting with `fen`. Stops at the first illegal move. */
export function linePositions(fen: Fen, pv: readonly Uci[]): readonly LinePosition[] {
  const start = createGame(fen)
  if (!start.ok) return [{ fen, last: null, san: null }]
  const out: LinePosition[] = [{ fen: start.value.fen, last: null, san: null }]
  let game = start.value
  for (const uci of pv) {
    const next = applyMove(game, uci)
    if (!next.ok) break
    game = next.value
    const played = game.history.at(-1)
    out.push({
      fen: game.fen,
      last: played === undefined ? null : { from: played.from, to: played.to },
      san: played?.san ?? null,
    })
  }
  return out
}

export interface NumberedMove {
  /** `4.` before a White move, `4…` before a Black move that opens a line, else empty. */
  readonly prefix: string
  readonly san: San
}

export function numberedLine(fen: Fen, sans: readonly San[]): readonly NumberedMove[] {
  let white = fen.split(' ')[1] !== 'b'
  let full = fullmoveNumberOf(fen)
  return sans.map((san, i) => {
    const prefix = white ? `${String(full)}.` : i === 0 ? `${String(full)}…` : ''
    if (!white) full += 1
    white = !white
    return { prefix, san }
  })
}

/** `4.Nxd4` or `4…exd4`: a single move with its number, as Sage's notes quote it. */
export function moveLabel(fen: Fen, san: San): string {
  const [first] = numberedLine(fen, [san])
  return first === undefined ? san : `${first.prefix}${first.san}`
}

/**
 * The score from White's side, as the prototype prints it: `+1.30`, `−0.40`, `+M3`.
 * `score` is from `mover`'s side.
 */
export function formatEval(score: EngineScore, mover: Color): string {
  const sign = mover === 'white' ? 1 : -1
  if (score.kind === 'mate') {
    if (score.moves === 0) return '#'
    const forWhite = score.moves * sign > 0
    return `${forWhite ? '+' : '−'}M${String(Math.abs(score.moves))}`
  }
  const pawns = (score.value * sign) / 100
  const body = Math.abs(pawns).toFixed(2)
  if (body === '0.00') return '0.00'
  return `${pawns > 0 ? '+' : '−'}${body}`
}

export function formatThreshold(cp: number): string {
  return formatEval({ kind: 'cp', value: cp }, 'white')
}

export function ordinal(n: number): string {
  const tens = n % 100
  const suffix = tens > 10 && tens < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${String(n)}${suffix}`
}

export const sideName = (color: Color): string => (color === 'white' ? 'White' : 'Black')

/**
 * Sage's note for one candidate until a model writes real ones: the engine's best
 * reply and its verdict, nothing invented. "Best reply is 4…exd4. The engine rates
 * this +1.30, good for White."
 */
export function engineSummary(state: ThinkState, candidate: Candidate): string | null {
  const result = resultFor(state, candidate.uci)
  if (result === undefined) return null
  const positions = linePositions(state.fen, result.pv.slice(0, 2))
  const afterMove = positions[1]
  const reply = positions[2]
  const replyText =
    afterMove !== undefined && reply?.san != null
      ? `Best reply is ${moveLabel(afterMove.fen, reply.san)}. `
      : ''
  return `${replyText}The engine rates this ${formatEval(result.score, state.color)}, ${verdictOf(result.cp)} for ${sideName(state.color)}.`
}
