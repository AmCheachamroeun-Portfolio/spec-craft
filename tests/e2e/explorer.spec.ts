import { expect, test } from '@playwright/test'
import { watchErrors } from './helpers'

test.describe('hardware explorer', () => {
  test('lists parts by category, filters by search and shows a 3D preview', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/explorer?c=gpu')
    const list = page.getByRole('region', { name: 'Parts' }).or(page.locator('[aria-label="Parts"]')).first()
    await expect(list).toBeVisible()
    await page.getByRole('searchbox').or(page.getByRole('textbox')).first().fill('4090')
    await expect(page.getByText(/RTX 4090/).first()).toBeVisible()
    await page.getByText(/RTX 4090/).first().click()
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 20_000 })
    expect(errors).toEqual([])
  })

  test('adds a part to the build and reflects it in the builder', async ({ page }) => {
    await page.goto('/explorer?c=cpu')
    await page.getByText('Ryzen 5 7600').first().click()
    await page.getByRole('button', { name: 'Add to build' }).click()
    await page.goto('/builder')
    await expect(page.getByText('Ryzen 5 7600').first()).toBeVisible()
  })

  test('selecting two parts opens the comparison table', async ({ page }) => {
    await page.goto('/compare?parts=amd-ryzen-5-7600,amd-ryzen-7-7800x3d&c=cpu')
    await expect(page.getByRole('table')).toBeVisible()
    await expect(page.getByRole('columnheader', { name: /7600/ })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: /7800X3D/ })).toBeVisible()
  })

  test('comparing builds works from query parameters', async ({ page }) => {
    await page.goto('/compare?builds=preset:entry-1080p,preset:enthusiast-4k')
    await expect(page.getByRole('table')).toBeVisible()
  })
})
