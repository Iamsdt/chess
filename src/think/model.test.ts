import { describe, expect, it } from 'vitest'

import { makeEngineLine, toFen, toSquare, toUci, type EngineScore, type Fen } from '@/domain'

import {
  addCandidate,
  addEngineBest,
  canCheck,
  collectResults,
  createThink,
  engineBest,
  engineSummary,
  formatEval,
  guessesRight,
  linePositions,
  MAX_CANDIDATES,
  missedBest,
  moveLabel,
  multiPvFor,
  numberedLine,
  ordinal,
  pickReason,
  povCp,
  predict,
  removeCandidate,
  restart,
  reveal,
  scoreBeforeMove,
  select,
  step,
  verdictOf,
  type ThinkState,
} from './model'

/** Italian Game after 3…Nd4: White to move. */
const ITALIAN = toFen('r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4')
/** The same game one move later, Black to move. */
const AFTER_NXD4 = toFen('r1bqkbnr/pppp1ppp/8/4p3/2BNP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 4')

const cp = (value: number): EngineScore => ({ kind: 'cp', value })
const line = (pv: string[], score: EngineScore, multipv = 1) =>
  makeEngineLine({ multipv, depth: 14, score, pv: pv.map(toUci) })

function start(fen = ITALIAN): ThinkState {
  const state = createThink(fen)
  if (state === null) throw new Error('bad fen')
  return state
}

/** Nxd4 best, O-O second, Nxe5 a mistake; c3 left out of the lines on purpose. */
const LINES = [
  line(['f3e5', 'd8g5'], cp(-80), 3),
  line(['f3d4', 'e5d4', 'e1g1'], cp(130), 1),
  line(['e1g1', 'd4f3'], cp(60), 2),
]

function revealed(): ThinkState {
  let s = start()
  s = addCandidate(s, toUci('e1g1'))
  s = addCandidate(s, toUci('f3e5'))
  s = predict(s, 0, 'good')
  s = predict(s, 1, 'good')
  return reveal(s, collectResults(s.fen, LINES, 14))
}

describe('think model: pick', () => {
  it('opens on the position with the side to move and no candidates', () => {
    const s = start()
    expect(s).toMatchObject({ stage: 'pick', color: 'white', candidates: [] })
    // A string that never passed `toFen`, as a corrupted saved position would be.
    expect(createThink('not a fen' as Fen)).toBeNull()
  })

  it('adds board moves and UCI as lettered candidates, never playing them', () => {
    let s = start()
    s = addCandidate(s, { from: toSquare('f3'), to: toSquare('d4') })
    s = addCandidate(s, toUci('e1g1'))
    expect(s.candidates.map((c) => c.san)).toEqual(['Nxd4', 'O-O'])
    expect(s.fen).toBe(ITALIAN)
    expect(s.candidates[0]).toMatchObject({ from: 'f3', to: 'd4', pred: null })
  })

  it('ignores duplicates, illegal moves and a fifth candidate', () => {
    let s = start()
    s = addCandidate(s, toUci('f3d4'))
    s = addCandidate(s, toUci('f3d4'))
    s = addCandidate(s, toUci('a1a8'))
    expect(s.candidates).toHaveLength(1)
    for (const uci of ['e1g1', 'c2c3', 'b1c3', 'd2d3']) s = addCandidate(s, toUci(uci))
    expect(s.candidates).toHaveLength(MAX_CANDIDATES)
    expect(s.candidates.map((c) => c.uci)).not.toContain('d2d3')
  })

  it('removes a candidate and keeps the rest in order', () => {
    let s = start()
    for (const uci of ['f3d4', 'e1g1', 'c2c3']) s = addCandidate(s, toUci(uci))
    s = removeCandidate(s, 1)
    expect(s.candidates.map((c) => c.san)).toEqual(['Nxd4', 'c3'])
  })

  it('enables the check with one candidate, guesses optional', () => {
    let s = start()
    expect(canCheck(s)).toBe(false)
    expect(pickReason(s)).toBe('Add at least one candidate.')
    s = addCandidate(s, toUci('f3d4'))
    s = addCandidate(s, toUci('e1g1'))
    expect(canCheck(s)).toBe(true)
    expect(pickReason(s)).toBe('2 lines ready. Guess first to test yourself.')
    s = predict(s, 0, 'good')
    s = predict(s, 1, 'equal')
    expect(pickReason(s)).toBe('2 lines ready.')
    // The same guess again clears it.
    s = predict(s, 1, 'equal')
    expect(s.candidates[1]?.pred).toBeNull()
  })

  it('asks for one line per legal move, capped at 64', () => {
    expect(multiPvFor(0)).toBe(1)
    expect(multiPvFor(33)).toBe(33)
    expect(multiPvFor(218)).toBe(64)
  })
})

describe('think model: scores and verdicts', () => {
  it('folds mates into ±10000 minus the distance, from the mover’s side', () => {
    expect(povCp(cp(42))).toBe(42)
    expect(povCp({ kind: 'mate', moves: 3 })).toBe(9997)
    expect(povCp({ kind: 'mate', moves: -2 })).toBe(-9998)
    expect(povCp({ kind: 'mate', moves: 0 })).toBe(-10000)
    expect(povCp({ kind: 'mate', moves: 1 })).toBeGreaterThan(povCp({ kind: 'mate', moves: 2 }))
  })

  it('calls +0.75 good and −0.50 bad, and everything between equal', () => {
    expect(verdictOf(75)).toBe('good')
    expect(verdictOf(74)).toBe('equal')
    expect(verdictOf(-49)).toBe('equal')
    expect(verdictOf(-50)).toBe('bad')
    expect(verdictOf(9997)).toBe('good')
  })

  it('turns the opponent’s score after a move into the mover’s score before it', () => {
    expect(scoreBeforeMove(cp(-130))).toEqual(cp(130))
    expect(scoreBeforeMove({ kind: 'mate', moves: -1 })).toEqual({ kind: 'mate', moves: 2 })
    expect(scoreBeforeMove({ kind: 'mate', moves: 0 })).toEqual({ kind: 'mate', moves: 1 })
    expect(scoreBeforeMove({ kind: 'mate', moves: 3 })).toEqual({ kind: 'mate', moves: -3 })
  })

  it('prints scores from White’s side as the prototype does', () => {
    expect(formatEval(cp(130), 'white')).toBe('+1.30')
    expect(formatEval(cp(130), 'black')).toBe('−1.30')
    expect(formatEval(cp(0), 'black')).toBe('0.00')
    expect(formatEval({ kind: 'mate', moves: 3 }, 'white')).toBe('+M3')
    expect(formatEval({ kind: 'mate', moves: 3 }, 'black')).toBe('−M3')
  })

  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '101st',
    ])
  })
})

describe('think model: reveal', () => {
  it('ranks every scored move best first among all legal moves', () => {
    const results = collectResults(ITALIAN, LINES, 14)
    expect(results.moves.map((m) => [m.san, m.rank])).toEqual([
      ['Nxd4', 1],
      ['O-O', 2],
      ['Nxe5', 3],
    ])
    expect(results.total).toBeGreaterThan(3)
  })

  it('skips lines whose first move is not legal here', () => {
    const results = collectResults(ITALIAN, [line(['e7e5'], cp(10)), ...LINES], 14)
    expect(results.moves).toHaveLength(3)
  })

  it('scores guesses against the engine’s verdict', () => {
    const s = revealed()
    expect(s.stage).toBe('reveal')
    // O-O +0.60 is equal, not good; Nxe5 −0.80 is bad.
    expect(guessesRight(s)).toEqual({ right: 0, total: 2 })
  })

  it('offers the engine’s first choice when the user missed it, as the next letter', () => {
    let s = revealed()
    expect(engineBest(s)?.san).toBe('Nxd4')
    expect(missedBest(s)).toBe(true)
    s = addEngineBest(s)
    expect(s.candidates.map((c) => c.san)).toEqual(['O-O', 'Nxe5', 'Nxd4'])
    expect(s.candidates[2]?.pred).toBeNull()
    expect(s.selected).toBe(2)
    expect(missedBest(s)).toBe(false)
    // An unguessed comparison does not count towards "guesses right".
    expect(guessesRight(s).total).toBe(2)
  })

  it('steps through the selected line and clamps at both ends', () => {
    let s = select(revealed(), 1)
    expect(s.ply).toBe(0)
    s = step(s, 'prev')
    expect(s.ply).toBe(0)
    s = step(s, 'next')
    expect(s.ply).toBe(1)
    s = step(s, 'last')
    expect(s.ply).toBe(2)
    s = step(s, 'next')
    expect(s.ply).toBe(2)
    s = step(s, 'first')
    expect(s.ply).toBe(0)
    expect(step(s, 99).ply).toBe(2)
  })

  it('starts over on the same position with nothing kept', () => {
    const s = restart(revealed())
    expect(s).toMatchObject({ stage: 'pick', candidates: [], results: null, fen: ITALIAN })
  })

  it('summarises each candidate from the engine line alone', () => {
    let s = start()
    s = addCandidate(s, toUci('f3d4'))
    s = predict(s, 0, 'good')
    s = reveal(s, collectResults(s.fen, LINES, 14))
    const c = s.candidates[0]
    if (c === undefined) throw new Error('no candidate')
    expect(engineSummary(s, c)).toBe(
      'Best reply is 4…exd4. The engine rates this +1.30, good for White.',
    )
  })
})

describe('think model: lines', () => {
  it('lists every position along a line with its last move', () => {
    const positions = linePositions(ITALIAN, [toUci('f3d4'), toUci('e5d4')])
    expect(positions).toHaveLength(3)
    expect(positions[1]).toMatchObject({
      fen: AFTER_NXD4,
      san: 'Nxd4',
      last: { from: 'f3', to: 'd4' },
    })
    expect(positions[2]?.san).toBe('exd4')
  })

  it('numbers a line from either side', () => {
    expect(
      numberedLine(
        ITALIAN,
        ['Nxd4', 'exd4', 'O-O'].map((s) => s as never),
      ),
    ).toEqual([
      { prefix: '4.', san: 'Nxd4' },
      { prefix: '', san: 'exd4' },
      { prefix: '5.', san: 'O-O' },
    ])
    expect(moveLabel(AFTER_NXD4, 'exd4' as never)).toBe('4…exd4')
  })
})
