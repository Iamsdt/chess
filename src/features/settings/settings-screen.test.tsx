import 'fake-indexeddb/auto'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import { vault } from '@/coach/runtime/vault'
import { clearAllData, profileRepo, settingsRepo } from '@/data'
import { ThemeProvider } from '@/design'

import { SettingsScreen } from './settings-screen'

beforeAll(() => {
  class ResizeObserverStub implements ResizeObserver {
    observe(): void {
      // Nothing is ever laid out in jsdom.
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
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
})

const axeOptions = { rules: { 'color-contrast': { enabled: false } } }

function renderSettingsScreen() {
  const rootRoute = createRootRoute()
  const settingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings',
    component: SettingsScreen,
  })
  const onboardingRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/onboarding',
    component: () => <div>Onboarding Screen</div>,
  })

  const routeTree = rootRoute.addChildren([settingsRoute, onboardingRoute])
  const history = createMemoryHistory({ initialEntries: ['/settings'] })
  const router = createRouter({ routeTree, history })

  return render(
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>,
  )
}

/** The first test click loads the request code lazily, which jsdom transforms on demand. */
const SLOW = { timeout: 8000 }

describe('SettingsScreen', () => {
  beforeEach(async () => {
    await clearAllData()
    localStorage.clear()
  })

  it('renders heading with accessible name "Settings"', async () => {
    renderSettingsScreen()

    const heading = await screen.findByRole('heading', { level: 1, name: 'Settings' })
    expect(heading).toBeInTheDocument()
  })

  it('passes automated accessibility checks', async () => {
    const { container } = renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })

    const results = await axe(container, axeOptions)
    expect(results.violations.map((violation) => violation.id)).toEqual([])
  })

  it('saves the profile: name on blur and level on tap, creating the profile if needed', async () => {
    renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })

    const nameInput = screen.getByLabelText('Name')
    fireEvent.change(nameInput, { target: { value: 'Magnus' } })
    fireEvent.blur(nameInput)
    await waitFor(async () => {
      expect((await profileRepo.get())?.displayName).toBe('Magnus')
    })

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Level' })).getByRole('button', { name: 'Strong' }),
    )
    await waitFor(async () => {
      expect((await profileRepo.get())?.skillLevel).toBe('strong')
    })
  })

  it('applies the look at once and keeps it in the database', async () => {
    renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })

    fireEvent.click(screen.getByRole('button', { name: 'Dark' }))
    fireEvent.click(screen.getByRole('button', { name: 'Walnut' }))
    fireEvent.click(screen.getByRole('button', { name: 'Staunty' }))

    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.dataset.board).toBe('walnut')
    expect(screen.getByRole('button', { name: 'Walnut' })).toHaveAttribute('aria-pressed', 'true')

    await waitFor(async () => {
      const saved = await settingsRepo.peek()
      expect(saved?.theme).toBe('dark')
      expect(saved?.board.theme).toBe('walnut')
      expect(saved?.board.pieceSet).toBe('staunty')
    })
  })

  it('keeps two quick toggles instead of letting the second overwrite the first', async () => {
    renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Move sounds' })).getByRole('button', {
        name: 'Off',
      }),
    )
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Blunder guard' })).getByRole('button', {
        name: 'Off',
      }),
    )
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Spoiler guard' })).getByRole('button', {
        name: 'Off',
      }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Blunt' }))
    await waitFor(async () => {
      const saved = await settingsRepo.peek()
      expect(saved?.sound.moveSounds).toBe(false)
      expect(saved?.play.trainingWheels).toBe(false)
      expect(saved?.coach.spoilerGuard).toBe(false)
      expect(saved?.coach.tone).toBe('blunt')
    })
  })

  it('offers exactly the six presets and no on-device model', async () => {
    renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })

    const options = within(screen.getByLabelText('Provider'))
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(options).toEqual(['OpenAI', 'Anthropic', 'Gemini', 'OpenRouter', 'Ollama', 'Custom'])
    expect(document.body.textContent).not.toMatch(/on-device|Hugging Face|decision model/i)
    expect(screen.getByText('Not connected')).toBeInTheDocument()
  })

  it('fills the base URL and model for a preset and stores them', async () => {
    renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })

    fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'openrouter' } })
    expect(screen.getByLabelText('Base URL')).toHaveValue('https://openrouter.ai/api/v1')
    expect(screen.getByLabelText('Model')).toHaveValue('openai/gpt-5-mini')
    await waitFor(async () => {
      const saved = await settingsRepo.peek()
      expect(saved?.coach.provider).toBe('openrouter')
      expect(saved?.coach.model).toBe('openai/gpt-5-mini')
    })
  })

  it('keeps the key in the vault, never in settings, and flips the status pill', async () => {
    renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })

    const key = screen.getByLabelText(/API key/)
    expect(key).toHaveAttribute('type', 'password')
    fireEvent.change(key, { target: { value: 'AIza-test-key-ABCDEFGH1234' } })
    fireEvent.blur(key)

    expect(await screen.findByText('Configured')).toBeInTheDocument()
    expect(JSON.stringify(await settingsRepo.peek())).not.toContain('ABCDEFGH')
    expect(await vault.loadKey('gemini')).toBe('AIza-test-key-ABCDEFGH1234')

    fireEvent.click(screen.getByRole('button', { name: 'Show key' }))
    expect(screen.getByLabelText(/API key/)).toHaveAttribute('type', 'text')

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(await screen.findByText('Not connected')).toBeInTheDocument()
    await waitFor(async () => {
      expect(await vault.hasKey('gemini')).toBe(false)
    })
  })

  it('explains how the key is kept and sets a passphrase from the safety dialog', async () => {
    renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    await vault.saveKey('gemini', 'AIza-test-key-ABCDEFGH1234')

    fireEvent.click(screen.getByRole('button', { name: /How is my key kept safe/ }))
    const dialog = await screen.findByRole('dialog', { name: 'How your API key is kept' })
    expect(within(dialog).getByText('Encrypted at rest')).toBeInTheDocument()
    expect(within(dialog).getByText('Safest: a proxy you control')).toBeInTheDocument()

    const submit = within(dialog).getByRole('button', { name: 'Set passphrase' })
    fireEvent.change(within(dialog).getByLabelText('Passphrase'), { target: { value: 'short' } })
    expect(submit).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('Passphrase'), {
      target: { value: 'correct horse battery' },
    })
    fireEvent.click(submit)

    expect(await within(dialog).findByText(/Passphrase set/, {}, SLOW)).toBeInTheDocument()
    expect((await vault.status()).passphraseSet).toBe(true)
    // The key still reads back while this session holds the passphrase.
    expect(await vault.loadKey('gemini')).toBe('AIza-test-key-ABCDEFGH1234')
    await vault.clearPassphrase()
  })

  it('says the key is not needed for Ollama', async () => {
    renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })

    fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'ollama' } })
    expect(await screen.findByText('(not needed for Ollama)')).toBeInTheDocument()
    expect(screen.getByLabelText(/API key/)).toHaveAttribute('placeholder', 'leave empty')
    expect(screen.getByLabelText('Base URL')).toHaveValue('http://localhost:11434/v1')
    expect(
      screen.getByText(`OLLAMA_ORIGINS=${window.location.origin} ollama serve`),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy Ollama command' })).toBeInTheDocument()
    expect(await screen.findByText('Configured')).toBeInTheDocument()
  })

  describe('Test connection', () => {
    const fetchMock = vi.fn()
    beforeEach(() => {
      fetchMock.mockReset()
      vi.stubGlobal('fetch', fetchMock)
    })
    afterEach(() => {
      vi.unstubAllGlobals()
    })

    async function setUp(model: string): Promise<void> {
      renderSettingsScreen()
      await screen.findByRole('heading', { level: 1, name: 'Settings' })
      fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'ollama' } })
      // The provider is a stored setting: wait for it to land before testing against it.
      await screen.findByText('(not needed for Ollama)')
      fireEvent.change(screen.getByLabelText('Model'), { target: { value: model } })
    }

    it('reports the model count and whether the model is there', async () => {
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify({ data: [{ id: 'qwen3:8b' }, { id: 'llama3.2' }] })),
      )
      await setUp('qwen3:8b')
      fireEvent.click(screen.getByRole('button', { name: 'Test connection' }))
      await waitFor(() => {
        expect(
          within(screen.getByRole('region', { name: 'Sage model' })).getByRole('status'),
        ).toHaveTextContent('Connected. 2 models available, including qwen3:8b.')
      }, SLOW)
      expect(fetchMock.mock.calls[0]?.[0]).toBe('http://localhost:11434/v1/models')
    })

    it('says when the model is not on the server', async () => {
      fetchMock.mockResolvedValue(new Response(JSON.stringify({ data: [{ id: 'llama3.2' }] })))
      await setUp('nope')
      fireEvent.click(screen.getByRole('button', { name: 'Test connection' }))
      expect(await screen.findByText(/1 model available/, {}, SLOW)).toBeInTheDocument()
      expect(screen.getByText('nope isn’t one of them.')).toBeInTheDocument()
    })

    it('shows the HTTP status of an error answer', async () => {
      fetchMock.mockResolvedValue(new Response('{}', { status: 401 }))
      await setUp('qwen3:8b')
      fireEvent.click(screen.getByRole('button', { name: 'Test connection' }))
      expect(await screen.findByText('The server answered 401.')).toBeInTheDocument()
      expect(screen.getByText(/Check the key and base URL\./)).toBeInTheDocument()
    })

    it('explains a network failure', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
      await setUp('qwen3:8b')
      fireEvent.click(screen.getByRole('button', { name: 'Test connection' }))
      expect(
        await screen.findByText('Couldn’t reach http://localhost:11434/v1.'),
      ).toBeInTheDocument()
      expect(screen.getByText(/the browser blocked it \(CORS\)\./)).toBeInTheDocument()
    })
  })

  it('does not clear anything until DELETE is typed, then wipes the database and look', async () => {
    await settingsRepo.update({ dailyGoalMinutes: 30 })
    localStorage.setItem('ck-board', 'walnut')
    renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })

    fireEvent.click(screen.getByRole('button', { name: 'Delete local data' }))
    const dialog = screen.getByRole('dialog', { name: 'Clear everything on this device?' })
    const confirm = within(dialog).getByRole('button', { name: 'Clear all data' })
    expect(confirm).toBeDisabled()

    fireEvent.change(within(dialog).getByLabelText('Type DELETE to confirm'), {
      target: { value: 'delete' },
    })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('Type DELETE to confirm'), {
      target: { value: 'DELETE' },
    })
    expect(confirm).toBeEnabled()
    fireEvent.click(confirm)

    await waitFor(async () => {
      expect(await settingsRepo.peek()).toBeUndefined()
    })
    expect(localStorage.getItem('ck-board')).toBeNull()
  })

  it('can be cancelled out of the clear dialog', async () => {
    renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })

    fireEvent.click(screen.getByRole('button', { name: 'Delete local data' }))
    const dialog = screen.getByRole('dialog', { name: 'Clear everything on this device?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(
      screen.queryByRole('dialog', { name: 'Clear everything on this device?' }),
    ).not.toBeInTheDocument()
  })

  it('offers backup export and import', async () => {
    renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })

    expect(screen.getByRole('button', { name: /Export backup/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Import backup/i })).toBeInTheDocument()
    expect(screen.getByLabelText('Backup file')).toHaveAttribute('type', 'file')
  })

  it('links to the first-run setup', async () => {
    renderSettingsScreen()
    await screen.findByRole('heading', { level: 1, name: 'Settings' })

    expect(screen.getByRole('link', { name: 'Run setup again' })).toHaveAttribute(
      'href',
      '/onboarding',
    )
  })
})
