import { useEffect, useState } from 'react'

import type { Color, Fen, Uci } from '@/domain'
import { engine as appEngine, type Engine } from '@/engine'
import { linePositions, THINK_DEPTH } from '@/think'

import { buildRefutation, type Refutation } from './refutation'

export type RefutationStatus = 'off' | 'searching' | 'ready' | 'error'

export interface RefutationState {
  readonly status: RefutationStatus
  readonly refutation: Refutation | null
  readonly error: string | null
}

const OFF: RefutationState = { status: 'off', refutation: null, error: null }
const SEARCHING: RefutationState = { status: 'searching', refutation: null, error: null }

const ENGINE_FAILED = 'The engine could not finish this look. Try again.'
const NO_WORKERS = 'This browser cannot run the engine: Web Workers are blocked.'

interface Keyed {
  readonly key: string
  readonly state: RefutationState
}

export interface UseRefutationOptions {
  readonly engine?: Engine | undefined
  readonly fen: Fen
  readonly playedUci: Uci
  readonly mover: Color
  readonly enabled: boolean
  /** Bump to search again after a failure. */
  readonly attempt?: number
}

/**
 * Asks the live engine how it answers the learner's move: one search of the position after
 * it, whose principal variation is the refutation. The search dies with the screen, the
 * position or `enabled` going false, so leaving "Why is it bad?" stops the engine.
 */
export function useRefutation({
  engine,
  fen,
  playedUci,
  mover,
  enabled,
  attempt = 0,
}: UseRefutationOptions): RefutationState {
  const [latest, setLatest] = useState<Keyed | null>(null)
  const key = `${fen}|${playedUci}|${String(attempt)}`

  useEffect(() => {
    if (!enabled) return
    const after = linePositions(fen, [playedUci])[1]
    if (after === undefined) {
      queueMicrotask(() => {
        setLatest({ key, state: { status: 'error', refutation: null, error: ENGINE_FAILED } })
      })
      return
    }
    if (engine === undefined && typeof Worker !== 'function') {
      queueMicrotask(() => {
        setLatest({ key, state: { status: 'error', refutation: null, error: NO_WORKERS } })
      })
      return
    }
    const controller = new AbortController()

    void (async () => {
      const stream = (engine ?? appEngine).analyse(after.fen, {
        lane: 'interactive',
        multiPv: 1,
        depth: THINK_DEPTH,
        signal: controller.signal,
      })
      let step = await stream.next()
      while (step.done !== true) step = await stream.next()
      if (controller.signal.aborted) return
      const outcome = step.value
      const top = outcome.ok ? outcome.value.lines[0] : undefined
      const refutation =
        top === undefined
          ? null
          : buildRefutation({
              fen,
              playedUci,
              mover,
              pv: top.pv,
              scoreAfter: top.score,
            })
      setLatest({
        key,
        state:
          refutation === null
            ? { status: 'error', refutation: null, error: ENGINE_FAILED }
            : { status: 'ready', refutation, error: null },
      })
    })().catch(() => {
      if (!controller.signal.aborted) {
        setLatest({ key, state: { status: 'error', refutation: null, error: ENGINE_FAILED } })
      }
    })

    return () => {
      controller.abort()
    }
  }, [engine, fen, playedUci, mover, enabled, key])

  if (!enabled) return OFF
  return latest?.key === key ? latest.state : SEARCHING
}
