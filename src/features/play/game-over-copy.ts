import type { Color, GameResult, GameTermination } from '@/domain'

export const TERMINATION_COPY: Readonly<Record<GameTermination, string>> = {
  checkmate: 'by checkmate',
  resignation: 'by resignation',
  timeout: 'on time',
  stalemate: 'by stalemate',
  'insufficient-material': 'with too little material left to mate',
  'threefold-repetition': 'by repetition',
  'fifty-move-rule': 'by the fifty-move rule',
  agreement: 'by agreement',
  abandoned: 'because the game was left',
  'in-progress': '',
  unknown: '',
}

/** Why the headline is a fact and not a verdict: "You lost" is the score, and the
 *  screen that follows is where the game gets turned into something to learn. */
export function headline(result: GameResult, youPlay: Color): string {
  if (result === '1/2-1/2') return 'Drawn'
  if (result === '*') return 'Game over'
  const youWon = (result === '1-0') === (youPlay === 'white')
  return youWon ? 'You won' : 'Stockfish won'
}
