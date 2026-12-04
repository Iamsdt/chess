import { Link } from '@tanstack/react-router'

import {
  Button,
  CtaButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/design'
import type { Color, GameResult, GameTermination } from '@/domain'

import { headline, TERMINATION_COPY } from '../game-over-copy'

import type { ReviewQueueState } from '../use-play-game'

export interface GameOverDialogProps {
  readonly open: boolean
  readonly result: GameResult
  readonly termination: GameTermination
  readonly youPlay: Color
  readonly review: ReviewQueueState
  /** The finished game, so the review can be opened from here. */
  readonly gameId?: string
  readonly onClose: () => void
}

export function GameOverDialog({
  open,
  result,
  termination,
  youPlay,
  review,
  gameId,
  onClose,
}: GameOverDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{headline(result, youPlay)}</DialogTitle>
          <DialogDescription>
            {`${result} ${TERMINATION_COPY[termination]}`.trim()}
          </DialogDescription>
        </DialogHeader>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {review.status === 'queued'
            ? 'The full review is queued and will run in the background. Your mistakes go to Mistakes when it finishes.'
            : review.status === 'failed'
              ? `${review.message} The game is saved, so you can start the review from your games list.`
              : 'Saving the game…'}
        </p>
        <DialogFooter className="flex-wrap gap-2 sm:justify-end">
          <Button variant="ghost" onClick={onClose}>
            Stay on the board
          </Button>
          {gameId !== undefined && review.status === 'queued' && (
            <Button variant="outline" asChild>
              <Link to="/games/review" search={{ id: gameId }}>
                Open the review
              </Link>
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link to="/games">My games</Link>
          </Button>
          <CtaButton asChild>
            <Link to="/play">New game</Link>
          </CtaButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
