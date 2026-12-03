import { expect, test } from '@playwright/test'

/**
 * S25: a fresh browser reaches a usable Today screen in under a minute, with no dead ends.
 * Every test starts as a first-time visitor, so the first-run guard is part of the path.
 */

test.use({ storageState: { cookies: [], origins: [] } })

const BUDGET_MS = 60_000

test('three steps, a name and a deferred coach reach Today within the minute', async ({
  page,
}) => {
  const started = Date.now()
  await page.goto('/')
  await expect(page).toHaveURL(/\/onboarding$/)

  // 1. Name
  await page.getByLabel('Your name').fill('Ada')
  await page.getByRole('button', { name: 'Continue' }).click()

  // 2. Level
  await page.getByRole('button', { name: /^Club/ }).click()
  await expect(page.getByRole('button', { name: /^Club/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Continue' }).click()

  // 3. Coach, later
  await expect(
    page.getByRole('heading', { level: 2, name: 'Connect Sage to a model?' }),
  ).toBeVisible()
  await page.getByRole('button', { name: /^Later/ }).click()
  await page.getByRole('button', { name: 'Finish' }).click()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ada')
  expect(Date.now() - started).toBeLessThan(BUDGET_MS)

  // Setup is not offered again.
  await page.reload()
  await expect(page).toHaveURL(/\/$/)
})

test('Skip works from the first screen and leaves a usable app', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Skip', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.goto('/puzzles')
  await expect(page).toHaveURL(/\/puzzles$/)
})

test('choosing to set Sage up now finishes setup and opens Settings', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: /^Set it up now/ }).click()
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page).toHaveURL(/\/settings$/)
})

test('setup can be replayed from Settings and keeps the saved name', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Your name').fill('Grace')
  await page.getByRole('button', { name: 'Skip', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)

  await page.goto('/settings')
  await page.getByRole('tab', { name: 'Profile & data' }).click()
  await page.getByRole('link', { name: 'Run setup again' }).click()
  await expect(page).toHaveURL(/\/onboarding$/)
  await expect(page.getByLabel('Your name')).toHaveValue('Grace')
})
