import { expect, test } from '@playwright/test'

import { connectSage, MOCK_REPLY, openSage } from './helpers/sage'

/**
 * The panel's contents at the narrowest supported width (tablet).
 *
 * The overlay behaviour itself — scrim, focus trap, escape to close — belongs to
 * the shell. What is checked here is that everything inside the panel stays
 * usable once it is only tablet width wide: nothing overflows sideways, the composer is
 * reachable, and a reply still arrives.
 */

test.use({ viewport: { width: 768, height: 1024 } })

test('the panel is usable at tablet width', async ({ page }) => {
  await connectSage(page)
  await page.goto('/')
  const panel = await openSage(page)

  const box = await panel.boundingBox()
  expect(box?.width ?? 0).toBeLessThanOrEqual(768)

  const composer = panel.getByLabel('Message Sage')
  await composer.fill('What should I work on?')
  await panel.getByRole('button', { name: 'Send' }).click()

  const live = panel.locator('[data-slot="coach-live-region"]')
  await expect(live).toHaveText(/^Sage said:/, { timeout: 15_000 })
  await expect(live).toContainText(MOCK_REPLY)

  // No sideways scroll inside the thread: bubbles and cards must wrap, not spill.
  const thread = panel.locator('[data-slot="coach-thread"]')
  const overflow = await thread.evaluate((node) => node.scrollWidth - node.clientWidth)
  expect(overflow).toBeLessThanOrEqual(1)
})
