import 'fake-indexeddb/auto'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import { clearAllData, profileRepo } from '@/data'
import { ThemeProvider } from '@/design'
import { createProfile } from '@/domain'

import { OnboardingScreen } from './onboarding-screen'

beforeAll(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
})

const axeOptions = { rules: { 'color-contrast': { enabled: false } } }

function renderOnboarding() {
  const root = createRootRoute()
  const routes = [
    createRoute({ getParentRoute: () => root, path: '/onboarding', component: OnboardingScreen }),
    createRoute({ getParentRoute: () => root, path: '/', component: () => <div>Today</div> }),
    createRoute({
      getParentRoute: () => root,
      path: '/settings',
      component: () => <div>Settings</div>,
    }),
  ]
  const router = createRouter({
    routeTree: root.addChildren(routes),
    history: createMemoryHistory({ initialEntries: ['/onboarding'] }),
  })
  return render(
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>,
  )
}

const next = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
}

describe('OnboardingScreen', () => {
  beforeEach(async () => {
    await clearAllData()
    localStorage.clear()
  })

  it('opens on the name question and passes accessibility checks', async () => {
    const { container } = renderOnboarding()
    expect(
      await screen.findByRole('heading', { level: 2, name: 'What should I call you?' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled()
    // A random name is filled in, so nobody has to type one.
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toMatch(
      /^[A-Z][a-z]+ [A-Z][a-z]+ \d{2}$/,
    )
    expect((await axe(container, axeOptions)).violations.map((v) => v.id)).toEqual([])
  })

  it('saves a random name when the learner skips straight away', async () => {
    renderOnboarding()
    const generated = ((await screen.findByLabelText('Your name')) as HTMLInputElement).value
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(await screen.findByText('Today')).toBeInTheDocument()
    expect((await profileRepo.get())?.displayName).toBe(generated)
  })

  it('asks three questions, saves the answers, and lands on Today', async () => {
    renderOnboarding()
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Ada' } })
    next()
    fireEvent.click(screen.getByRole('button', { name: /Club/ }))
    next()
    expect(
      screen.getByRole('heading', { level: 2, name: 'Connect Sage to a model?' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))

    expect(await screen.findByText('Today')).toBeInTheDocument()
    const profile = await profileRepo.get()
    expect(profile?.displayName).toBe('Ada')
    expect(profile?.skillLevel).toBe('club')
    expect(profile?.goals).toEqual([])
    expect(profile?.onboardingCompletedAt).toBeDefined()
  })

  it('goes to Settings when the learner wants to connect Sage now', async () => {
    renderOnboarding()
    await screen.findByLabelText('Your name')
    next()
    next()
    fireEvent.click(screen.getByRole('button', { name: /Set it up now/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    expect(await screen.findByText('Settings')).toBeInTheDocument()
  })

  it('offers no on-device model, and Back returns to the previous question', async () => {
    renderOnboarding()
    await screen.findByLabelText('Your name')
    next()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(
      screen.getByRole('heading', { level: 2, name: 'What should I call you?' }),
    ).toBeInTheDocument()
    next()
    next()
    expect(screen.queryByText(/on-device|Hugging Face|decision model/i)).not.toBeInTheDocument()
  })

  it('starts from the saved answers when setup is replayed, and keeps earned ratings', async () => {
    await profileRepo.save(
      createProfile({
        displayName: 'Grace',
        skillLevel: 'strong',
        goals: ['tactics'],
        timeZone: 'UTC',
        onboardingCompleted: true,
      }),
    )
    renderOnboarding()
    await waitFor(() => {
      expect(screen.getByLabelText('Your name')).toHaveValue('Grace')
    })
    next()
    expect(screen.getByRole('button', { name: /Strong/ })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    await waitFor(async () => {
      expect((await profileRepo.get())?.displayName).toBe('Grace')
    })
    expect((await profileRepo.get())?.goals).toEqual(['tactics'])
  })
})
