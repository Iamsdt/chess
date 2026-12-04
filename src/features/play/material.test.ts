import { describe, expect, it } from 'vitest'

import { materialOf } from './material'

describe('materialOf', () => {
  it('is level with nothing captured at the start', () => {
    const material = materialOf('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
    expect(material.white).toEqual({ captured: [], lead: 0 })
    expect(material.black).toEqual({ captured: [], lead: 0 })
  })

  it('gives the lead and the taken pieces to the side that captured', () => {
    // White has taken a knight and a pawn; Black has taken a pawn.
    const material = materialOf('r1bqkbnr/ppp1pppp/8/8/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 4')
    expect(material.white).toEqual({ captured: ['P', 'N'], lead: 3 })
    expect(material.black).toEqual({ captured: ['P'], lead: 0 })
  })

  it('counts a promoted queen in the lead without inventing a capture', () => {
    // White promoted a pawn to a second queen; nothing else is off the board but that pawn.
    const material = materialOf('rnbqkbnr/pppppppp/8/8/8/Q7/PPPPPPP1/RNBQKBNR w - - 0 30')
    expect(material.black.captured).toEqual(['P'])
    expect(material.white).toEqual({ captured: [], lead: 8 })
  })
})
