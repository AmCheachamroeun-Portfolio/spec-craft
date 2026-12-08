import { expect, test } from '@playwright/test'
import { startFromPreset } from './helpers'

test.describe('responsive layout', () => {
  test('no horizontal overflow on the main pages', async ({ page }) => {
    for (const route of ['/builder', '/explorer', '/builds', '/guides', '/settings', '/compare']) {
      await page.goto(route)
      await page.waitForTimeout(500)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `${route} overflows horizontally`).toBeLessThanOrEqual(1)
    }
  })

  test('the navigation is reachable through the menu button', async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) >= 1024, 'the menu button only exists below the desktop breakpoint')
    await page.goto('/builder')
    await page.getByRole('button', { name: 'Open menu' }).click()
    await page.getByRole('link', { name: 'Explorer' }).click()
    await expect(page).toHaveURL(/\/explorer/)
  })

  test('the builder shows the 3D canvas on a phone viewport', async ({ page }) => {
    await startFromPreset(page, 0)
    await expect(page.locator('canvas').first()).toBeVisible()
  })
})
