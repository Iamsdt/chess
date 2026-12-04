import { z } from 'zod'

import { taughtRepo } from '@/data'

import { defaultModeFor } from '../../modes'

import { defineTool, type CoachToolGroup, type CoachToolOutput } from './types'

/**
 * S21b · Memory (coach-agent.md §5, §6): `saveNote` and `rememberTaught`.
 *
 * Both write to the browser's database and nowhere else.
 *
 * - `saveNote` is the user's data, so it only proposes: the note is written when the user
 *   confirms the card (`performAction` → `ports.saveNote`).
 * - `rememberTaught` is Sage's own bookkeeping (the Taught layer), so it writes at once. The
 *   user sees and clears it under "What Sage sees".
 */

const WAITING = 'Proposed on a card. Nothing is saved until the user confirms.'

/** `Knight forks` → `knight-forks`: one row per concept, however the model phrases it. */
export function conceptKey(label: string): string {
  return label
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

interface MemoryOutput extends CoachToolOutput {
  readonly status: 'proposed' | 'remembered' | 'failed'
  readonly note: string
}

export const memoryTools: CoachToolGroup = (env) => ({
  saveNote: defineTool({
    description:
      'Propose saving a short takeaway to the user’s notes. The user confirms on a card; nothing is saved until then.',
    inputSchema: z.object({
      text: z.string().min(1).max(2000).describe('The takeaway, in one or two sentences.'),
    }),
    execute: ({ text }): MemoryOutput => {
      env.emit({
        kind: 'action',
        action: 'save-note',
        title: 'Save to your notes',
        detail: text,
        items: [text],
      })
      return { status: 'proposed', note: WAITING, summary: 'proposed: save note' }
    },
  }),

  rememberTaught: defineTool({
    description:
      'Record a chess concept you have just explained, so later answers build on it instead of repeating it. Call once per concept, after explaining it.',
    inputSchema: z.object({
      label: z
        .string()
        .min(2)
        .max(80)
        .describe('The concept in a few words, e.g. "Knight forks" or "Opposition".'),
    }),
    execute: async ({ label }): Promise<MemoryOutput> => {
      const id = conceptKey(label)
      if (id === '') return { status: 'failed', note: 'Give the concept a name in words.' }
      const saved = await taughtRepo.record({
        id,
        label: label.trim(),
        mode: defaultModeFor(env.context.screen),
      })
      return saved.ok
        ? { status: 'remembered', note: `Remembered: ${label}`, summary: `taught: ${label}` }
        : { status: 'failed', note: 'Could not save that to memory.' }
    },
  }),
})
