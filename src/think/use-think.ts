import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { BoardMovable, BoardMove, LegalMoveMap } from '@/board'
import type { Arrow, BoardShapes, Color, EngineScore, Fen, Square } from '@/domain'
import { engine as appEngine, type Engine } from '@/engine'

import { CHECK_ABORTED, runThinkCheck, type CheckProgress } from './engine-check'
import {
  addCandidate,
  addEngineBest,
  CANDIDATE_KINDS,
  CANDIDATE_LETTERS,
  createThink,
  engineBest,
  legalMovesOf,
  linePositions,
  missedBest,
  predict,
  removeCandidate,
  restart,
  resultFor,
  reveal,
  select,
  step,
  type LinePosition,
  type StepTarget,
  type ThinkState,
  type Verdict,
} from './model'
import { notesFor, thinkNotes } from './notes'

export type CheckStatus = 'idle' | 'checking' | 'error'

export interface UseThinkOptions {
  /** Injectable so tests can drive a fake engine with no worker. */
  readonly engine?: Engine | undefined
  /** Where "Done" goes. Left out, the panel shows no exit. */
  readonly onExit?: (() => void) | undefined
}

export interface ThinkBoard {
  readonly fen: Fen
  readonly orientation: Color
  readonly movable: BoardMovable
  readonly legalMoves: LegalMoveMap
  readonly isPromotion: (from: Square, to: Square) => boolean
  readonly onMove: (move: BoardMove) => void
  readonly shapes: BoardShapes
}

export interface Think {
  /** `null` for a position the rules layer refuses. */
  readonly state: ThinkState | null
  readonly status: CheckStatus
  readonly progress: CheckProgress | null
  readonly error: string | null
  readonly legalCount: number
  /** Everything a `<Board>` needs while Think is on. */
  readonly board: ThinkBoard
  /** The selected candidate's score from the mover's side; `null` while it is hidden. */
  readonly score: EngineScore | null
  /** Every position along the selected line, from the Think position. */
  readonly line: readonly LinePosition[]
  readonly canExit: boolean
  readonly remove: (index: number) => void
  readonly predict: (index: number, verdict: Verdict) => void
  readonly check: () => void
  readonly cancel: () => void
  readonly select: (index: number) => void
  readonly step: (target: StepTarget) => void
  readonly restart: () => void
  readonly addBest: () => void
  readonly exit: () => void
}

const workersAvailable = (): boolean => typeof Worker === 'function'
const NO_LINE: readonly LinePosition[] = []

/**
 * Think, bound to one position: `useThink(fen, { onExit })` plus `<ThinkPanel think={…}/>`
 * and `<ThinkBar think={…}/>` is the whole mode, for any board.
 *
 * The search is aborted when the user leaves (unmount, "Done", "Start over") or the
 * position changes, so a check never outlives the screen that asked for it.
 */
export function useThink(fen: Fen, { engine, onExit }: UseThinkOptions = {}): Think {
  const [held, setHeld] = useState(() => ({ fen, state: createThink(fen) }))
  const [status, setStatus] = useState<CheckStatus>('idle')
  const [progress, setProgress] = useState<CheckProgress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  // A new position starts a new Think. Resetting during render keeps one frame from
  // showing the old position's candidates on the new board.
  if (held.fen !== fen) {
    setHeld({ fen, state: createThink(fen) })
    setStatus('idle')
    setProgress(null)
    setError(null)
  }
  const state = held.fen === fen ? held.state : null

  const abort = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
  }, [])

  useEffect(() => abort, [fen, abort])

  // Sage's notes live exactly as long as the reveal on screen.
  useEffect(() => {
    if (state?.stage === 'reveal') thinkNotes.set(notesFor(state))
    else thinkNotes.clear()
  }, [state])
  useEffect(
    () => () => {
      thinkNotes.clear()
    },
    [],
  )

  const update = useCallback((fn: (s: ThinkState) => ThinkState) => {
    setHeld((h) => (h.state === null ? h : { ...h, state: fn(h.state) }))
  }, [])

  const check = useCallback(() => {
    if (state === null || status === 'checking') return
    if (engine === undefined && !workersAvailable()) {
      setStatus('error')
      setError('This browser cannot run the engine: Web Workers are blocked.')
      return
    }
    abort()
    const controller = new AbortController()
    abortRef.current = controller
    setStatus('checking')
    setError(null)
    setProgress(null)
    const snapshot = state
    void runThinkCheck({
      engine: engine ?? appEngine,
      state: snapshot,
      signal: controller.signal,
      onProgress: (p) => {
        if (!controller.signal.aborted) setProgress(p)
      },
    }).then((result) => {
      if (controller.signal.aborted) return
      abortRef.current = null
      setProgress(null)
      if (!result.ok) {
        setStatus(result.error.message === CHECK_ABORTED ? 'idle' : 'error')
        setError(result.error.message === CHECK_ABORTED ? null : result.error.message)
        return
      }
      setStatus('idle')
      setHeld((h) =>
        h.fen === snapshot.fen && h.state !== null
          ? { ...h, state: reveal(h.state, result.value) }
          : h,
      )
    })
  }, [state, status, engine, abort])

  const cancel = useCallback(() => {
    abort()
    setStatus('idle')
    setProgress(null)
  }, [abort])

  const exit = useCallback(() => {
    abort()
    thinkNotes.clear()
    onExit?.()
  }, [abort, onExit])

  const picking = state?.stage === 'pick' && status !== 'checking'

  const thinkFen = state?.fen
  const legal = useMemo(() => (thinkFen === undefined ? [] : legalMovesOf(thinkFen)), [thinkFen])
  const legalMoves = useMemo<LegalMoveMap>(() => {
    const map = new Map<Square, Square[]>()
    for (const move of legal) map.set(move.from, [...(map.get(move.from) ?? []), move.to])
    return map
  }, [legal])
  const isPromotion = useCallback(
    (from: Square, to: Square) =>
      legal.some((m) => m.from === from && m.to === to && m.promotion !== undefined),
    [legal],
  )
  const onMove = useCallback(
    (move: BoardMove) => {
      if (!picking) return
      update((s) => addCandidate(s, move))
    },
    [picking, update],
  )

  const selected = state?.candidates[state.selected]
  const selectedResult =
    state === null || selected === undefined ? undefined : resultFor(state, selected.uci)
  const line = useMemo(
    () =>
      state === null || selectedResult === undefined
        ? NO_LINE
        : linePositions(state.fen, selectedResult.pv),
    [state, selectedResult],
  )

  const board = useMemo<ThinkBoard>(() => {
    const color = state?.color ?? 'white'
    const shapes: BoardShapes = { highlight: [], focus: [], check: null, arrows: [], marks: [] }
    if (state === null) {
      return { fen, orientation: color, movable: 'none', legalMoves, isPromotion, onMove, shapes }
    }
    const candidateArrows = (dimOthers: boolean): Arrow[] =>
      state.candidates.map((c, i) => ({
        from: c.from,
        to: c.to,
        kind: CANDIDATE_KINDS[i] ?? 'cand-d',
        label: CANDIDATE_LETTERS[i] ?? '?',
        ...(dimOthers && i !== state.selected ? { faint: true } : {}),
      }))
    if (state.stage === 'pick') {
      shapes.arrows = candidateArrows(false)
      return {
        fen: state.fen,
        orientation: color,
        movable: picking ? color : 'none',
        legalMoves,
        isPromotion,
        onMove,
        shapes,
      }
    }
    const at = line[Math.min(state.ply, line.length - 1)]
    if (state.ply === 0) {
      shapes.arrows = candidateArrows(true)
      const best = engineBest(state)
      const bestMove = best === null ? undefined : legal.find((m) => m.uci === best.uci)
      if (missedBest(state) && bestMove !== undefined) {
        shapes.arrows.push({
          from: bestMove.from,
          to: bestMove.to,
          kind: 'engine',
          dashed: true,
          faint: true,
        })
      }
    } else {
      const next = line[state.ply + 1]?.last
      if (next != null) {
        shapes.arrows = [
          {
            from: next.from,
            to: next.to,
            kind: CANDIDATE_KINDS[state.selected] ?? 'cand-d',
            faint: true,
          },
        ]
      }
    }
    if (at?.last != null) shapes.highlight = [at.last.from, at.last.to]
    return {
      fen: at?.fen ?? state.fen,
      orientation: color,
      movable: 'none',
      legalMoves,
      isPromotion,
      onMove,
      shapes,
    }
  }, [state, fen, line, legal, legalMoves, isPromotion, onMove, picking])

  return {
    state,
    status,
    progress,
    error,
    legalCount: legal.length,
    board,
    score: state?.stage === 'reveal' ? (selectedResult?.score ?? null) : null,
    line,
    canExit: onExit !== undefined,
    remove: (index) => {
      update((s) => removeCandidate(s, index))
    },
    predict: (index, verdict) => {
      update((s) => predict(s, index, verdict))
    },
    check,
    cancel,
    select: (index) => {
      update((s) => select(s, index))
    },
    step: (target) => {
      update((s) => step(s, target))
    },
    restart: () => {
      abort()
      setStatus('idle')
      setError(null)
      update(restart)
    },
    addBest: () => {
      update(addEngineBest)
    },
    exit,
  }
}
