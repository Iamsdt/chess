import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'

import { makeCoachContext, makeCoachMessage, toFen, toMessageId, toThreadId } from '@/domain'
import type { CoachMessage } from '@/domain'

import { createMockCoach } from '../mock-coach'
import { createUnconfiguredCoach } from '../runtime/unconfigured-port'

import { CoachPanel, type CoachContextBase } from './coach-panel'
import { CoachThread, VIRTUALIZE_AFTER_ROWS } from './coach-thread'

const { spoilerGuard: _guard, allowEngineLines: _engine, ...CONTEXT } = makeCoachContext()
const BASE: CoachContextBase = CONTEXT

const instantMock = () => createMockCoach({ thinkingMs: 0, chunkMs: 0 })

function liveRegion(container: HTMLElement): HTMLElement {
  const region = container.querySelector<HTMLElement>('[data-slot="coach-live-region"]')
  if (region === null) throw new Error('the panel must always render its live region')
  return region
}

const INTRO = {
  ctx: 'Today · your plan',
  intro: 'Today’s plan is short.',
  introNote: 'Tell me if you’d rather do endgames.',
  tries: ['Plan my week', 'What should I work on?'],
} as const
const START = toFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')

describe('CoachPanel', () => {
  it('opens on the screen’s intro, the position Sage is looking at and Try asking', () => {
    render(
      <CoachPanel
        context={BASE}
        port={instantMock()}
        {...INTRO}
        look={{ fen: START, label: 'Daily puzzle' }}
      />,
    )
    expect(screen.getByText(/^Today · your plan · /)).toBeInTheDocument()
    expect(screen.getByText('Today’s plan is short.')).toBeInTheDocument()
    expect(screen.getByText('Tell me if you’d rather do endgames.')).toBeInTheDocument()
    const looking = screen.getByText('Looking at').closest('[data-slot="coach-looking-at"]')
    expect(looking).toHaveTextContent('Daily puzzle')
    expect(looking).toHaveTextContent('Black to move')
    expect(screen.getByText('Try asking')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Plan my week' })).toBeInTheDocument()
    // Nothing scripted: no persona switcher, no seeded conversation.
    expect(screen.queryByRole('button', { name: /mode/i })).not.toBeInTheDocument()
    expect(screen.queryAllByRole('article')).toHaveLength(0)
  })

  it('streams a reply and announces it once, as prose, in the live region', async () => {
    const user = userEvent.setup()
    const { container } = render(<CoachPanel context={BASE} port={instantMock()} {...INTRO} />)

    await user.type(screen.getByLabelText('Message Sage'), 'Why is my knight bad?')
    await user.click(screen.getByRole('button', { name: 'Send' }))

    expect(screen.getByText('Why is my knight bad?')).toBeInTheDocument()

    await waitFor(() => {
      expect(liveRegion(container)).toHaveTextContent(/^Sage said:/)
    })
    // The markers never reach the announcement.
    expect(liveRegion(container).textContent).not.toContain('**')
  })

  it('sends a Try asking question with one tap, and keeps the intro above it', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CoachPanel
        context={BASE}
        port={createMockCoach({ thinkingMs: 400, chunkMs: 0 })}
        {...INTRO}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'What should I work on?' }))
    expect(container.querySelector('[data-slot="coach-typing"]')).not.toBeNull()
    expect(liveRegion(container)).toHaveTextContent('Sage is writing')
    expect(screen.getByText('Today’s plan is short.')).toBeInTheDocument()
    await waitFor(() => {
      expect(container.querySelector('[data-slot="coach-typing"]')).toBeNull()
    })
  })

  it('offers Stop while streaming instead of Send', async () => {
    const user = userEvent.setup()
    render(
      <CoachPanel
        context={BASE}
        port={createMockCoach({ thinkingMs: 400, chunkMs: 0 })}
        {...INTRO}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Plan my week' }))
    const stop = screen.getByRole('button', { name: 'Stop' })
    await user.click(stop)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument()
    })
  })

  it('says plainly that no model is connected, and points to Settings', async () => {
    const user = userEvent.setup()
    render(
      <CoachPanel context={BASE} port={createUnconfiguredCoach()} connected={false} {...INTRO} />,
    )
    expect(screen.getByRole('link', { name: 'No model connected' })).toHaveAttribute(
      'href',
      '/settings#coach',
    )
    await user.click(screen.getByRole('button', { name: 'Plan my week' }))
    expect(await screen.findByText('Settings → Sage model')).toBeInTheDocument()
  })

  it('invites a first question when the screen has no intro', () => {
    render(<CoachPanel context={BASE} port={instantMock()} />)
    expect(screen.getByText(/Ask Sage anything/)).toBeInTheDocument()
  })

  it('shows a skeleton while the screen works out what Sage can see', () => {
    const { container } = render(<CoachPanel context={BASE} port={instantMock()} loading />)
    expect(container.querySelector('[data-slot="coach-thread-skeleton"]')).not.toBeNull()
  })

  it('offers a calm retry when the port fails', async () => {
    const user = userEvent.setup()
    render(
      <CoachPanel
        context={BASE}
        tries={['Ask anything']}
        port={createMockCoach({
          thinkingMs: 0,
          script: [{ text: '', failWith: 'Sage could not reach your provider just now.' }],
        })}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Ask anything' }))
    await waitFor(() => {
      expect(screen.getByText('Sage could not reach your provider just now.')).toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument()
  })

  it('flips the no-spoilers and engine toggles', async () => {
    const user = userEvent.setup()
    render(<CoachPanel context={BASE} port={instantMock()} />)
    const spoilers = screen.getByRole('button', { name: 'No spoilers' })
    const engine = screen.getByRole('button', { name: 'Engine' })
    expect(spoilers).toHaveAttribute('aria-pressed', 'true')
    expect(engine).toHaveAttribute('aria-pressed', 'false')
    await user.click(spoilers)
    await user.click(engine)
    expect(spoilers).toHaveAttribute('aria-pressed', 'false')
    expect(engine).toHaveAttribute('aria-pressed', 'true')
  })

  it('starts a new conversation that keeps the intro and drops the messages', async () => {
    const user = userEvent.setup()
    render(<CoachPanel context={BASE} port={instantMock()} {...INTRO} />)
    await user.click(screen.getByRole('button', { name: 'Plan my week' }))
    // Once the chat has begun the starters step aside; only the sent message remains.
    expect(await screen.findAllByText('Plan my week')).toHaveLength(1)
    expect(screen.queryByText('Try asking')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'New conversation' }))
    expect(screen.getByRole('button', { name: 'Plan my week' })).toBeInTheDocument()
    expect(screen.getByText('Try asking')).toBeInTheDocument()
    expect(screen.getByText('Today’s plan is short.')).toBeInTheDocument()
  })

  it('shows what Sage sees from the context it will send', async () => {
    const user = userEvent.setup()
    const cleared: string[] = []
    render(
      <CoachPanel
        context={{ ...BASE, summary: 'Earlier chats asked about: forks' }}
        port={instantMock()}
        onClearLayer={(layer) => {
          cleared.push(layer)
        }}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'What Sage sees' }))
    const sheet = await screen.findByRole('dialog')
    const summary = within(sheet).getByText('Earlier chats asked about: forks')
    expect(summary).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Clear Summary' }))
    expect(cleared).toEqual(['summary'])
  })

  it('only renders a close button when the shell gives it one', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<CoachPanel context={BASE} port={instantMock()} />)
    expect(screen.queryByRole('button', { name: 'Close coach' })).not.toBeInTheDocument()

    let closed = 0
    rerender(
      <CoachPanel
        context={BASE}
        port={instantMock()}
        onClose={() => {
          closed += 1
        }}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Close coach' }))
    expect(closed).toBe(1)
  })

  it('has no axe violations', async () => {
    const { container } = render(
      <CoachPanel
        context={BASE}
        port={instantMock()}
        {...INTRO}
        look={{ fen: START, label: 'Daily puzzle' }}
      />,
    )
    const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations).toEqual([])
  })
})

describe('CoachThread', () => {
  function longThread(count: number): readonly CoachMessage[] {
    const threadId = toThreadId('thread-long')
    return Array.from({ length: count }, (_, index) =>
      makeCoachMessage({
        id: toMessageId(`message-long-${String(index)}`),
        threadId,
        role: index % 2 === 0 ? 'user' : 'sage',
        text: `Message number ${String(index)}`,
        attachments: [],
        quickReplies: [],
      }),
    )
  }

  it('renders every row while the thread is short', () => {
    const { container } = render(<CoachThread messages={longThread(10)} status="idle" />)
    const thread = container.querySelector<HTMLElement>('[data-slot="coach-thread"]')
    expect(thread).not.toBeNull()
    expect(within(thread!).getAllByText(/Message number/)).toHaveLength(10)
  })

  it('windows a long thread instead of mounting all of it', () => {
    const count = VIRTUALIZE_AFTER_ROWS * 4
    const { container } = render(<CoachThread messages={longThread(count)} status="idle" />)
    const thread = container.querySelector<HTMLElement>('[data-slot="coach-thread"]')
    expect(within(thread!).queryAllByText(/Message number/).length).toBeLessThan(count)
  })
})
