import 'fake-indexeddb/auto'

import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearAllData, puzzlesRepo } from '@/data'
import { ThemeProvider } from '@/design'
import { makePuzzle, toPuzzleId } from '@/domain'

import { PuzzleSolver } from './puzzle-solver'

beforeAll(() => {
  class ResizeObserverStub implements ResizeObserver {
    observe(): void {
      // Nothing is laid out in jsdom.
    }
    unobserve(): void {
      // See above.
    }
    disconnect(): void {
      // See above.
    }
  }
  globalThis.ResizeObserver = ResizeObserverStub
  Element.prototype.scrollIntoView = function scrollIntoView(): void {
    // No viewport in jsdom.
  }
})

describe('PuzzleSolver', () => {
  beforeEach(async () => {
    await clearAllData()
    await puzzlesRepo.bulkUpsert(
      ['a', 'b', 'c', 'd'].map((n) =>
        makePuzzle({ id: toPuzzleId(`p-${n}`), theme: 'skewer', title: 'Bishop 1 · Skewer' }),
      ),
    )
  })

  it('opens on a board with no arrows and no hint about the theme', async () => {
    const { container } = render(
      <ThemeProvider>
        <PuzzleSolver navigate={vi.fn()} />
      </ThemeProvider>,
    )
    expect(await screen.findByRole('heading', { level: 1, name: 'Find the move' })).toBeVisible()
    expect(container.querySelector('.vb-arrows')).toBeNull()
    expect(screen.queryByText(/skewer/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Think about the other moves/ })).toBeNull()
  })

  it('offers Think once the puzzle is over, and returns to the puzzle from it', async () => {
    render(
      <ThemeProvider>
        <PuzzleSolver navigate={vi.fn()} />
      </ThemeProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: /Skip/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Think about the other moves/ }))
    expect(await screen.findByText(/Click or drag to add a candidate/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Back to the puzzle/ }))
    expect(await screen.findByRole('button', { name: /Think about the other moves/ })).toBeVisible()
  })
})
