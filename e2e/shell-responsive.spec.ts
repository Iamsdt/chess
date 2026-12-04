import { expect, test } from '@playwright/test'

/** S04 acceptance: the layout at the three widths the sprint plan names, plus the rail
 *  rule that gives a board screen its width back. */

const sidebar = 'complementary'

test.describe('shell layout', () => {
  test('1440 · sidebar, page and a docked Sage panel', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')

    await expect(page.getByRole(sidebar, { name: 'Sidebar' })).toBeVisible()
    await expect(page.getByRole(sidebar, { name: 'Chat with Sage' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ask Sage' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toBeVisible()

    // Docked, not floating: the panel sits beside the page rather than over it.
    const panel = await page.getByRole(sidebar, { name: 'Chat with Sage' }).boundingBox()
    const main = await page.locator('main').boundingBox()
    expect(panel).not.toBeNull()
    expect(main).not.toBeNull()
    expect(panel?.x ?? 0).toBeGreaterThanOrEqual((main?.x ?? 0) + (main?.width ?? 0) - 1)
  })

  test('1440 on a board screen · the nav collapses to the icon rail', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/analysis')

    await expect(page.getByRole(sidebar, { name: 'Sidebar' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
  })

  test('1280 · the panel is docked from this width up', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 840 })
    await page.goto('/')

    await expect(page.getByRole(sidebar, { name: 'Chat with Sage' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ask Sage' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  test('1100 · the panel starts closed and opens over the page', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 840 })
    await page.goto('/')

    await expect(page.getByRole(sidebar, { name: 'Chat with Sage' })).toHaveCount(0)
    const asker = page.getByRole('button', { name: 'Ask Sage' })
    await expect(asker).toBeVisible()

    await asker.click()
    const panel = page.getByRole(sidebar, { name: 'Chat with Sage' })
    await expect(panel).toBeVisible()

    // Floating: the panel is pinned to the right edge of the window. It slides in, so
    // poll until the animation has settled instead of reading the box mid-flight.
    await expect
      .poll(async () => {
        const box = await panel.boundingBox()
        return Math.round((box?.x ?? 0) + (box?.width ?? 0))
      })
      .toBe(1100)
  })

  // The phone gate was removed: below 1024px the app now renders with the bottom tab bar.
  test.fixme('390 · a phone gets the "not for you" message instead of the app', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')

    await expect(page.getByRole('heading', { name: /too big for your pocket/i })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(0)
  })

  test('820 · a tablet gets the bottom bar in place of the sidebar', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 })
    await page.goto('/')

    await expect(page.getByRole(sidebar, { name: 'Sidebar' })).toHaveCount(0)

    const bar = page.getByRole('navigation', { name: 'Main navigation' })
    await expect(bar).toBeVisible()
    await bar.getByRole('link', { name: 'Puzzles' }).click()
    await expect(page).toHaveURL('/puzzles')

    // Sage is not a tab: it opens from the top bar, as an overlay at this width.
    await page.getByRole('button', { name: 'Ask Sage' }).click()
    await expect(page.getByRole(sidebar, { name: 'Chat with Sage' })).toBeVisible()
  })

  test('the panel preference survives a reload from a docked width', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')

    await page.getByRole('button', { name: 'Close coach' }).click()
    await expect(page.getByRole(sidebar, { name: 'Chat with Sage' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Ask Sage' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )

    await page.reload()
    await expect(page.getByRole('button', { name: 'Ask Sage' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    await expect(page.getByRole(sidebar, { name: 'Chat with Sage' })).toHaveCount(0)
  })

  test('a screen that asks for a quiet panel is obeyed', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.goto('/friends/live')

    await expect(page.getByRole(sidebar, { name: 'Chat with Sage' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Ask Sage' }).click()
    await expect(page.getByRole(sidebar, { name: 'Chat with Sage' })).toBeVisible()
    await expect(page.getByText('Paused for fair play during a live game')).toBeVisible()
  })
})
