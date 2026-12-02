import type { Color } from '@/domain'

import { sideName } from './model'

/**
 * What Sage says beside a board in Think (prototype `startThink`). Any screen that enters
 * Think publishes this, so the panel reads the same in Analysis, Play and Review.
 */
export function thinkSageCopy(toMove: Color) {
  return {
    intro: `Pick up to four moves you would seriously play, and guess how each one ends for ${sideName(toMove)}.`,
    introNote: 'I stay quiet until you check, so I don’t spoil it. Then I explain each line here.',
    tries: [
      'What are the forcing moves here?',
      'What does each side want?',
      'Which candidate am I missing?',
    ],
  } as const
}
