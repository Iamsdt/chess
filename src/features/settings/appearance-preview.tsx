import { Bell, Volume2 } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { Board } from '@/board'
import { Button, type BoardTheme, type PieceSet } from '@/design'
import { emptyBoardShapes, type BoardShapes, type Fen, type SoundSettings } from '@/domain'
import { createSoundPlayer, type SoundPlayer } from '@/features/play'

import { Card } from './settings-parts'

/** The last move (Bc4) tinted, so the highlight colour of each board shows too. */
const PREVIEW_SHAPES: BoardShapes = {
  ...emptyBoardShapes(),
  highlight: ['f1', 'c4'] as BoardShapes['highlight'],
}

/** An Italian Game a few moves in: every piece type on show, both colours, some open squares. */
const PREVIEW_FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R b KQkq - 0 5' as Fen

export interface AppearancePreviewProps {
  readonly boardTheme: BoardTheme
  readonly pieceSet: PieceSet
  readonly sound: SoundSettings
}

/**
 * The right-hand half of Appearance: the board exactly as games draw it, redrawn the moment a
 * board or piece set is picked, and a button per sound kind so the switch beside it can be heard.
 */
export function AppearancePreview({ boardTheme, pieceSet, sound }: AppearancePreviewProps) {
  const soundRef = useRef(sound)
  useEffect(() => {
    soundRef.current = sound
  }, [sound])

  const player = useRef<SoundPlayer | null>(null)
  useEffect(() => {
    const created = createSoundPlayer({ settings: () => soundRef.current })
    player.current = created
    return () => {
      created.close()
      player.current = null
    }
  }, [])

  return (
    <Card title="Preview">
      <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-lg ring-1 ring-border">
        <Board
          fen={PREVIEW_FEN}
          movable="none"
          boardTheme={boardTheme}
          pieceSet={pieceSet}
          coordinates
          shapes={PREVIEW_SHAPES}
          label="Board preview"
        />
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={!sound.moveSounds}
          onClick={() => {
            player.current?.play('move')
            window.setTimeout(() => player.current?.play('capture'), 350)
          }}
        >
          <Volume2 aria-hidden="true" />
          Hear move sound
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!sound.alertSounds}
          onClick={() => {
            player.current?.play('piece-lost')
            window.setTimeout(() => player.current?.play('low-time'), 600)
          }}
        >
          <Bell aria-hidden="true" />
          Hear alert sound
        </Button>
      </div>
    </Card>
  )
}
