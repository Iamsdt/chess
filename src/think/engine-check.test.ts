import { waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { makeEngineLine, toFen, toUci, type EngineScore } from '@/domain'
import { createEngine, type EngineEnvironment } from '@/engine'
import { createFakeEngineFleet, type FakeEngineFleet } from '@/engine/testing/fake-engine'

import { CHECK_FAILED, runThinkCheck, type CheckProgress } from './engine-check'
import { addCandidate, createThink, legalMovesOf, predict, type ThinkState } from './model'

const ENVIRONMENT: EngineEnvironment = {
  hardwareConcurrency: 8,
  deviceMemoryGb: 8,
  hasSharedArrayBuffer: true,
  crossOriginIsolated: true,
}

const ITALIAN = toFen('r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4')
const cp = (value: number): EngineScore => ({ kind: 'cp', value })
const line = (pv: string[], score: EngineScore, multipv: number, depth = 14) =>
  makeEngineLine({ multipv, depth, score, pv: pv.map(toUci) })

function setUp() {
  const fleet = createFakeEngineFleet({ autoFinishOnStop: true })
  return {
    fleet,
    engine: createEngine({ spawn: fleet.factory, environment: ENVIRONMENT, baseUrl: '/' }),
  }
}

function withCandidates(...ucis: string[]): ThinkState {
  let s = createThink(ITALIAN)
  if (s === null) throw new Error('bad fen')
  for (const uci of ucis) s = addCandidate(s, toUci(uci))
  s.candidates.forEach((_, i) => {
    if (s !== null) s = predict(s, i, 'good')
  })
  return s
}

async function nthSearch(fleet: FakeEngineFleet, n: number) {
  await waitFor(() => {
    expect(fleet.clients.flatMap((c) => c.searches).length).toBeGreaterThan(n)
  })
  const search = fleet.clients.flatMap((c) => c.searches)[n]
  if (search === undefined) throw new Error('no search')
  return search
}

describe('runThinkCheck', () => {
  it('runs one search: MultiPV per legal move, depth 14, interactive lane', async () => {
    const { fleet, engine } = setUp()
    const state = withCandidates('f3d4', 'e1g1')
    const progress: CheckProgress[] = []
    const running = runThinkCheck({
      engine,
      state,
      signal: new AbortController().signal,
      onProgress: (p) => progress.push(p),
    })

    const search = await nthSearch(fleet, 0)
    expect(search.request).toMatchObject({
      fen: ITALIAN,
      lane: 'interactive',
      depth: 14,
      multiPv: legalMovesOf(ITALIAN).length,
    })

    const lines = [line(['f3d4', 'e5d4'], cp(130), 1), line(['e1g1', 'd4f3'], cp(60), 2)]
    search.emit({ depth: 9, lines: lines.map((l) => ({ ...l, depth: 9 })) })
    await waitFor(() => {
      expect(progress.at(-1)).toEqual({ depth: 9, target: 14 })
    })
    search.finish({ depth: 14, lines })

    const result = await running
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.moves.map((m) => [m.san, m.rank, m.cp])).toEqual([
      ['Nxd4', 1, 130],
      ['O-O', 2, 60],
    ])
    expect(fleet.clients.flatMap((c) => c.searches)).toHaveLength(1)
    await engine.shutdown()
  })

  it('scores a candidate the lines missed on its own, from the position after it', async () => {
    const { fleet, engine } = setUp()
    const state = withCandidates('f3d4', 'h2h3')
    const running = runThinkCheck({ engine, state, signal: new AbortController().signal })

    const first = await nthSearch(fleet, 0)
    first.finish({ depth: 14, lines: [line(['f3d4', 'e5d4'], cp(130), 1)] })

    const second = await nthSearch(fleet, 1)
    expect(second.request.fen).not.toBe(ITALIAN)
    // From Black's side after h3: Black is 0.40 better, so h3 is −0.40 for White.
    second.finish({ depth: 13, lines: [line(['d4f3', 'g2f3'], cp(40), 1, 13)], score: cp(40) })

    const result = await running
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const h3 = result.value.moves.find((m) => m.san === 'h3')
    expect(h3).toMatchObject({ cp: -40, rank: null })
    expect(h3?.pv.map(String)).toEqual(['h2h3', 'd4f3', 'g2f3'])
    await engine.shutdown()
  })

  it('reports a failed search in plain words', async () => {
    const { fleet, engine } = setUp()
    const running = runThinkCheck({
      engine,
      state: withCandidates('f3d4'),
      signal: new AbortController().signal,
    })
    const search = await nthSearch(fleet, 0)
    search.finish({ lines: [], score: null, bestMove: null })
    const result = await running
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.message).toBe(CHECK_FAILED)
    await engine.shutdown()
  })

  it('stops the engine when the user leaves', async () => {
    const { fleet, engine } = setUp()
    const controller = new AbortController()
    const running = runThinkCheck({
      engine,
      state: withCandidates('f3d4'),
      signal: controller.signal,
    })
    const search = await nthSearch(fleet, 0)
    controller.abort()
    const result = await running
    expect(result.ok).toBe(false)
    await waitFor(() => {
      expect(search.stopped).toBe(true)
    })
    await engine.shutdown()
  })
})
