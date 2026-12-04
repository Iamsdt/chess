import { describe, expect, it } from 'vitest'

import { makeCoachContext, makeEngineLine, toFen, toPuzzleId, toUci } from '@/domain'

import { buildSystemPrompt, estimateTokens } from './system-prompt'

const BLACK_TO_MOVE = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP1N1PPP/R1BQ1RK1 b - - 3 7'

describe('buildSystemPrompt', () => {
  it('open Q&A: identity, hard limits, mode, tone and a compact context', () => {
    const prompt = buildSystemPrompt(makeCoachContext({ screen: 'settings', tone: 'friendly' }))
    expect(prompt).toContain('You are Sage')
    expect(prompt).toContain('Never invent an evaluation')
    expect(prompt).toContain('Never claim to move pieces on the learner')
    expect(prompt).toContain('Reply in the language the learner writes in')
    expect(prompt).toContain('Mode: Open Q&A')
    expect(prompt).toContain('Tone: friendly')
    expect(prompt).toContain('Position (FEN): r1bq1rk1/')
    expect(prompt).toContain('Side to move: White')
    expect(prompt).toContain('Puzzle rating 1482, play rating 1180')
    expect(prompt).toContain('Weakest themes: fork, back-rank')
    expect(prompt).toContain("1. depth 20, +0.34 (White's view): b1d2 a7a6 d2f1")
    expect(prompt).not.toContain('Spoiler guard is ON')
  })

  it('puzzle nudger with the guard on: hints only and the puzzle is named', () => {
    const prompt = buildSystemPrompt(
      makeCoachContext({
        screen: 'puzzle',
        tone: 'socratic',
        spoilerGuard: true,
        activePuzzle: { id: toPuzzleId('p1'), theme: 'fork', rating: 1500 },
      }),
    )
    expect(prompt).toContain('Mode: Puzzle nudger')
    expect(prompt).toContain('Tone: Socratic')
    expect(prompt).toContain('Spoiler guard is ON')
    expect(prompt).toContain('theme: fork, rating 1500')
  })

  it('does not apply the guard when it is off or no puzzle is active', () => {
    const base = { screen: 'puzzle' } as const
    expect(buildSystemPrompt(makeCoachContext({ ...base, spoilerGuard: false }))).not.toContain(
      'Spoiler guard is ON',
    )
    expect(buildSystemPrompt(makeCoachContext({ ...base, spoilerGuard: true }))).not.toContain(
      'Spoiler guard is ON',
    )
  })

  it('leaves engine lines out unless allowed, and says what to do without them', () => {
    const prompt = buildSystemPrompt(makeCoachContext({ allowEngineLines: false }))
    expect(prompt).not.toContain('Engine lines (the only source')
    expect(prompt).toContain('If there are no engine lines')
  })

  it("shows engine scores from White's side even when Black is to move", () => {
    const prompt = buildSystemPrompt(
      makeCoachContext({
        position: { fen: toFen(BLACK_TO_MOVE), orientation: 'black' },
        engineLines: [makeEngineLine({ score: { kind: 'cp', value: 50 }, pv: [toUci('a7a6')] })],
      }),
    )
    expect(prompt).toContain('Side to move: Black')
    expect(prompt).toContain("-0.50 (White's view)")
  })

  it('trims the least important context first to fit the token budget', () => {
    const full = buildSystemPrompt(makeCoachContext({ tokenBudget: 100_000 }))
    expect(full).toContain('Recent games:')

    const tight = makeCoachContext({ tokenBudget: Math.ceil(estimateTokens(full) * 0.97) })
    const trimmed = buildSystemPrompt(tight)
    expect(estimateTokens(trimmed)).toBeLessThanOrEqual(tight.tokenBudget)
    expect(trimmed).not.toContain('Recent games:')
    expect(trimmed).toContain('Position (FEN)')
    expect(trimmed).toContain('Never invent an evaluation')
  })

  it('never drops the fixed part, even for a tiny budget', () => {
    const prompt = buildSystemPrompt(makeCoachContext({ tokenBudget: 1 }))
    expect(prompt).toContain('You are Sage')
    expect(prompt).not.toContain('Position (FEN)')
  })
})
