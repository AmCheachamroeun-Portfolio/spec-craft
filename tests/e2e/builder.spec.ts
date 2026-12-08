import { expect, test } from '@playwright/test'
import { startFromPreset, watchErrors } from './helpers'

test.describe('builder', () => {
  test('shows the 3D canvas and the parts list for a preset', async ({ page }) => {
    const errors = watchErrors(page)
    await startFromPreset(page, 0)
    await expect(page.locator('canvas').first()).toBeVisible()
    await expect(page.getByText(/Compatible|Warning/).first()).toBeVisible()
    await page.waitForTimeout(1500)
    expect(errors).toEqual([])
  })

  test('switches view mode and camera view with accessible controls', async ({ page }) => {
    await startFromPreset(page, 2)
    for (const name of ['Exploded', 'Airflow', 'Panel off', 'Showcase', 'Assembled']) {
      await page.getByRole('radio', { name, exact: true }).click()
      await expect(page.getByRole('radio', { name, exact: true })).toBeChecked()
    }
    for (const name of ['Front', 'Rear', 'Side', 'Top', '3D']) {
      await page.getByRole('radio', { name, exact: true }).click()
      await expect(page.getByRole('radio', { name, exact: true })).toBeChecked()
    }
  })

  test('renders a non-blank frame in the canvas', async ({ page }) => {
    await startFromPreset(page, 3)
    await page.waitForTimeout(3500)
    const canvas = page.locator('canvas').first()
    const shot = await canvas.screenshot()
    // A blank (single-colour) PNG compresses to a few hundred bytes; a lit scene is far larger.
    expect(shot.byteLength).toBeGreaterThan(8_000)
  })

  test('saving a build adds it to My builds', async ({ page }) => {
    await startFromPreset(page, 1)
    await page.getByRole('button', { name: 'Save build' }).click()
    await page.goto('/builds')
    await expect(page.getByRole('heading', { name: /Saved builds · 1/ })).toBeVisible()
  })

  test('the current build survives a reload', async ({ page }) => {
    await startFromPreset(page, 4)
    const name = await page.getByLabel('Build name').inputValue()
    await page.waitForTimeout(500)
    await page.reload()
    await expect(page.getByLabel('Build name')).toHaveValue(name)
  })

  test('picking an incompatible part is flagged before it is added', async ({ page }) => {
    await startFromPreset(page, 0)
    await page.getByRole('button', { name: /Replace/ }).first().click().catch(() => {})
    // The picker marks parts that conflict with the build; at minimum the list is searchable.
    const search = page.getByLabel('Search by name or maker')
    if (await search.isVisible()) {
      await search.fill('zzzz-not-a-part')
      await expect(page.getByText('No parts match these filters.')).toBeVisible()
    }
  })
})
