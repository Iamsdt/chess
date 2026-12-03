import { expect, test, type Page } from '@playwright/test'

/**
 * S23's destructive flow: clearing everything needs the typed word, takes the saved
 * settings with it, and drops the person back at first-run setup on a clean slate.
 */

async function openData(page: Page): Promise<void> {
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'Profile & data' }).click()
}

/** The Level segmented control in the profile card (the saved setting this flow wipes). */
function level(page: Page, name: string) {
  return page.getByRole('group', { name: 'Level' }).getByRole('button', { name })
}

test('clear all asks for DELETE, wipes the settings and reloads to onboarding', async ({
  page,
}) => {
  await openData(page)
  await level(page, 'Strong').click()
  await expect(level(page, 'Strong')).toHaveAttribute('aria-pressed', 'true')

  // The save is asynchronous; a reload proves it reached the database.
  await page.reload()
  await openData(page)
  await expect(level(page, 'Strong')).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Delete local data' }).click()
  const dialog = page.getByRole('dialog', { name: 'Clear everything on this device?' })
  const confirm = dialog.getByRole('button', { name: 'Clear all data' })
  await expect(confirm).toBeDisabled()

  await dialog.getByLabel('Type DELETE to confirm').fill('delete')
  await expect(confirm).toBeDisabled()
  await dialog.getByLabel('Type DELETE to confirm').fill('DELETE')
  await expect(confirm).toBeEnabled()
  await confirm.click()

  await expect(page).toHaveURL(/\/onboarding$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome' })).toBeVisible()

  // Nothing survived: the level is back at its default. `ck-setup-prompted` is not
  // checked: the wipe removes it, but the first-run guard on the still-open Settings
  // page can see the profile vanish and set it again before the reload lands. Either
  // value is honest, because the person is being shown setup right now.
  await openData(page)
  await expect(level(page, 'Club')).toHaveAttribute('aria-pressed', 'true')
})

test('cancelling the dialog keeps everything', async ({ page }) => {
  await openData(page)
  await level(page, 'Strong').click()
  await expect(level(page, 'Strong')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Delete local data' }).click()
  await page
    .getByRole('dialog', { name: 'Clear everything on this device?' })
    .getByRole('button', { name: 'Cancel' })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await openData(page)
  await expect(level(page, 'Strong')).toHaveAttribute('aria-pressed', 'true')
})
