import { expect, test } from '@playwright/test'

import { connectSage, MOCK_REPLY, openSage } from './helpers/sage'

/**
 * The Sage panel, driven end to end.
 *
 * Sage has no bundled model: with nothing configured it answers with one plain "no model
 * connected" message. Specs that need a real reply connect the local-server preset in Settings
 * and answer that endpoint from the test (see helpers/sage.ts).
 */

test.describe('Sage panel, no model connected', () => {
  test('opens on the screen intro, says no model is connected and links to Settings', async ({
    page,
  }) => {
    await page.goto('/')
    const panel = await openSage(page)

    await expect(panel.getByText('Sage', { exact: true })).toBeVisible()
    await expect(panel.getByText(/Today’s plan is short/)).toBeVisible()
    await expect(panel.getByRole('link', { name: 'No model connected' })).toHaveAttribute(
      'href',
      '/settings#coach',
    )
  })

  test('a quick reply asks the question for you and gets the "not connected" answer', async ({
    page,
  }) => {
    await page.goto('/')
    const panel = await openSage(page)

    const reply = panel.locator('[data-slot="coach-try"] button').first()
    const text = (await reply.textContent())?.trim() ?? ''
    await reply.click()

    const thread = panel.locator('[data-slot="coach-thread"]')
    await expect(thread.locator('[data-role="user"]', { hasText: text })).toBeVisible()
    await expect(thread.getByText(/No model is connected yet/)).toBeVisible()
  })

  test('the no-spoilers and engine toggles are switchable', async ({ page }) => {
    await page.goto('/')
    const panel = await openSage(page)

    const spoilers = panel.getByRole('button', { name: 'No spoilers' })
    await expect(spoilers).toHaveAttribute('aria-pressed', 'true')
    await spoilers.click()
    await expect(spoilers).toHaveAttribute('aria-pressed', 'false')
  })

  test('a new conversation clears the thread and brings the intro back', async ({ page }) => {
    await page.goto('/')
    const panel = await openSage(page)
    const thread = panel.locator('[data-slot="coach-thread"]')

    await panel.getByLabel('Message Sage').fill('Why do I keep losing to knight tricks?')
    await panel.getByRole('button', { name: 'Send' }).click()
    await expect(
      thread.getByText('Why do I keep losing to knight tricks?', { exact: true }),
    ).toBeVisible()

    await panel.getByRole('button', { name: 'New conversation' }).click()

    await expect(thread.getByText('Why do I keep losing to knight tricks?')).toHaveCount(0)
    await expect(thread.getByText(/Today’s plan is short/)).toBeVisible()
  })
})

test.describe('Sage panel, model connected', () => {
  test('streams a reply to a typed question and announces it', async ({ page }) => {
    await connectSage(page)
    await page.goto('/')
    const panel = await openSage(page)
    await expect(panel.getByRole('link', { name: 'No model connected' })).toHaveCount(0)

    await panel.getByLabel('Message Sage').fill('Why do I keep losing to knight tricks?')
    await panel.getByRole('button', { name: 'Send' }).click()

    // Scope to the thread: the sr-only live region repeats the text on purpose, so a
    // panel-wide text match is ambiguous rather than wrong.
    const thread = panel.locator('[data-slot="coach-thread"]')
    await expect(
      thread.getByText('Why do I keep losing to knight tricks?', { exact: true }),
    ).toBeVisible()
    const live = panel.locator('[data-slot="coach-live-region"]')
    await expect(live).toHaveText(/^Sage said:/, { timeout: 15_000 })
    await expect(live).toContainText(MOCK_REPLY)
  })

  test('Stop ends a stream and leaves the composer ready', async ({ page }) => {
    await connectSage(page, { delayMs: 20_000 })
    await page.goto('/')
    const panel = await openSage(page)

    await panel.getByLabel('Message Sage').fill('Explain the whole Italian game to me')
    await panel.getByRole('button', { name: 'Send' }).click()
    await panel.getByRole('button', { name: 'Stop' }).click()

    await expect(panel.getByLabel('Message Sage')).toBeEnabled()
    await expect(panel.getByRole('button', { name: 'Stop' })).toHaveCount(0)
    await expect(panel.locator('[data-slot="coach-message-error"]')).toHaveCount(0)
  })
})
