import { expect, type Page } from '@playwright/test'

/** Collects console errors and uncaught exceptions so a spec can assert the page stayed clean. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    const text = message.text()
    // Software-GL drivers in headless Chrome log benign GPU messages.
    if (/GPU stall|GL Driver|swiftshader|WebGL/i.test(text)) return
    errors.push(`console: ${text}`)
  })
  return errors
}

/** Opens My builds and starts from the preset at `index`; lands in the Builder. */
export async function startFromPreset(page: Page, index = 0): Promise<void> {
  await page.goto('/builds')
  await page.getByRole('button', { name: 'Use as starting point' }).nth(index).click()
  await expect(page).toHaveURL(/\/builder/)
}
