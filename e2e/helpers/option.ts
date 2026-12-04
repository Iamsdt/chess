import { expect, type Page } from '@playwright/test'

/**
 * Pick a card in a play-setup option group the way a person does: click the visible card.
 * The radio input itself is visually hidden, so it cannot take a pointer; the wrapping label can.
 * Asserts the radio ends up checked.
 */
export async function chooseOption(page: Page, name: string | RegExp): Promise<void> {
  const radio = page.getByRole('radio', { name })
  await page.locator('label').filter({ has: radio }).click()
  await expect(radio).toBeChecked()
}
