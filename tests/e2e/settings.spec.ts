import { expect, test } from '@playwright/test'

test.describe('settings', () => {
  test('language choice switches the interface to Khmer and persists after reload', async ({ page }) => {
    await page.goto('/settings')
    await page.getByRole('radio', { name: 'ខ្មែរ' }).last().click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'km')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'km')
    await expect(page.getByRole('banner')).toContainText('SpecCraft')
  })

  test('theme choice sets the document theme and persists', async ({ page }) => {
    await page.goto('/settings')
    await page.getByRole('radio', { name: 'Dark' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.getByRole('radio', { name: 'Light' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  })

  test('the OS colour scheme is followed in System mode', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/settings')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  })

  test('storage keys use the SpecCraft namespace only', async ({ page }) => {
    await page.goto('/settings')
    await page.getByRole('radio', { name: 'Dark' }).click()
    const keys = await page.evaluate(() => Object.keys(localStorage))
    expect(keys.length).toBeGreaterThan(0)
    for (const key of keys) expect(key).toMatch(/^speccraft:/)
  })
})
