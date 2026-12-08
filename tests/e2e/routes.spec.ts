import { expect, test } from '@playwright/test'
import { watchErrors } from './helpers'

const ROUTES = ['/builder', '/explorer', '/builds', '/guides', '/guides/choosing-a-case', '/compare', '/settings']

test.describe('routes', () => {
  for (const route of ROUTES) {
    test(`${route} renders without console errors`, async ({ page }) => {
      const errors = watchErrors(page)
      await page.goto(route)
      await expect(page.getByRole('banner')).toContainText('SpecCraft')
      await expect(page.locator('main')).toBeVisible()
      await page.waitForTimeout(800)
      expect(errors).toEqual([])
    })
  }

  test('the home route redirects to the builder', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/builder$/)
  })

  test('an unknown route shows a not-found message, not a blank page', async ({ page }) => {
    await page.goto('/does-not-exist')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('the document title and description carry the SpecCraft identity', async ({ page }) => {
    await page.goto('/builder')
    await expect(page).toHaveTitle(/SpecCraft/)
    const description = await page.locator('meta[name="description"]').getAttribute('content')
    expect(description).toContain('interactive 3D PC builder')
    const html = await page.content()
    expect(html).not.toMatch(/rigcraft|rig-craft/i)
  })

  test('the skip link moves focus to the main region', async ({ page }) => {
    await page.goto('/explorer')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('#main')).toBeFocused()
  })
})
