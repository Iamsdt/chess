import { useSyncExternalStore } from 'react'

import {
  CANDIDATE_KINDS,
  CANDIDATE_LETTERS,
  engineSummary,
  formatEval,
  resultFor,
  type CandidateKind,
  type ThinkState,
} from './model'

/**
 * The notes Think posts to the Sage panel on reveal: one quote per candidate, edged in
 * that candidate's hue.
 *
 * A tiny module store rather than coach-thread messages, because these are not a
 * conversation. They describe the board on screen right now, so they live exactly as
 * long as the reveal does and never enter the saved thread.
 */

export interface ThinkNote {
  readonly letter: string
  readonly kind: CandidateKind
  readonly san: string
  readonly evalText: string
  readonly text: string
  /** Where the text came from. Only the engine, until Sage writes notes with a model. */
  readonly source: 'engine'
}

let current: readonly ThinkNote[] = []
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export const thinkNotes = {
  get: (): readonly ThinkNote[] => current,
  set: (notes: readonly ThinkNote[]): void => {
    current = notes
    emit()
  },
  clear: (): void => {
    if (current.length === 0) return
    current = []
    emit()
  },
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

export function useThinkNotes(): readonly ThinkNote[] {
  return useSyncExternalStore(thinkNotes.subscribe, thinkNotes.get, thinkNotes.get)
}

/** One engine-summary note per candidate that has a result. */
export function notesFor(state: ThinkState): readonly ThinkNote[] {
  const notes: ThinkNote[] = []
  state.candidates.forEach((candidate, i) => {
    const result = resultFor(state, candidate.uci)
    const text = engineSummary(state, candidate)
    if (result === undefined || text === null) return
    notes.push({
      letter: CANDIDATE_LETTERS[i] ?? '?',
      kind: CANDIDATE_KINDS[i] ?? 'cand-d',
      san: candidate.san,
      evalText: formatEval(result.score, state.color),
      text,
      source: 'engine',
    })
  })
  return notes
}
