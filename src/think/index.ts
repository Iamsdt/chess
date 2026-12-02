/**
 * Think: a mode of every board.
 *
 * ```tsx
 * const think = useThink(fen, { onExit })
 * <Board {...think.board} />
 * <ThinkBar think={think} />
 * <ThinkPanel think={think} />
 * ```
 *
 * The model (`model.ts`) is pure and unit-tested; the hook owns the one engine search;
 * the notes store carries Sage's per-candidate quotes to the coach panel.
 */
export * from './model'
export { CHECK_FAILED, runThinkCheck, type CheckProgress } from './engine-check'
export { notesFor, thinkNotes, useThinkNotes, type ThinkNote } from './notes'
export { ThinkNotes } from './think-notes'
export { thinkSageCopy } from './sage-copy'
export { CandidateTag, ThinkBar, ThinkPanel, type ThinkPanelProps } from './think-panel'
export {
  useThink,
  type CheckStatus,
  type Think,
  type ThinkBoard,
  type UseThinkOptions,
} from './use-think'
