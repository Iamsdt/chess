import { describe, expect, it } from 'vitest'

import { alertThresholdMs, LOW_TIME_MS } from './clock'
import { alertForMove, isAlertSound } from './sounds'

const quiet = { isCapture: false, isCastle: false, isCheck: false }

describe('alertForMove', () => {
  it('alerts when the opponent takes one of your pieces', () => {
    expect(alertForMove({ ...quiet, color: 'black', isCapture: true }, 'white')).toBe('piece-lost')
  })

  it('does not alert for your own capture or a quiet move', () => {
    expect(alertForMove({ ...quiet, color: 'white', isCapture: true }, 'white')).toBeUndefined()
    expect(alertForMove({ ...quiet, color: 'black' }, 'white')).toBeUndefined()
  })

  it('alerts on check from either side', () => {
    expect(alertForMove({ ...quiet, color: 'white', isCheck: true }, 'white')).toBe('check')
    expect(alertForMove({ ...quiet, color: 'black', isCheck: true }, 'white')).toBe('check')
  })
})

describe('sound kinds', () => {
  it('splits alerts from move sounds', () => {
    expect(isAlertSound('low-time')).toBe(true)
    expect(isAlertSound('piece-lost')).toBe(true)
    expect(isAlertSound('move')).toBe(false)
    expect(isAlertSound('capture')).toBe(false)
  })
})

describe('alertThresholdMs', () => {
  const minutes = (n: number) => n * 60_000

  it('warns at one minute in a normal game', () => {
    expect(alertThresholdMs({ kind: 'increment', initialMs: minutes(10), incrementMs: 0 })).toBe(
      60_000,
    )
  })

  it('falls back to the urgent 30 s in a game of two minutes or less', () => {
    expect(alertThresholdMs({ kind: 'increment', initialMs: minutes(2), incrementMs: 0 })).toBe(
      LOW_TIME_MS,
    )
  })
})
