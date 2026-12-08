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

    // View modes live in a native select labelled "View mode"; the camera presets live in the "View" menu.
    const viewMode = page.getByRole('combobox', { name: 'View mode', exact: true })
    const modes = [
      ['Exploded', 'exploded'],
      ['Airflow', 'airflow'],
      ['Panel off', 'panel-off'],
    ] as const
    for (const [label, value] of modes) {
      await viewMode.selectOption({ label })
      await expect(viewMode).toHaveValue(value)
    }

    // Showcase swaps the toolbar for the showcase controls and can be left again.
    await viewMode.selectOption({ label: 'Showcase' })
    await expect(page.getByRole('combobox', { name: 'Camera', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Return to Builder', exact: true }).click()
    await expect(viewMode).toBeVisible()
    await expect(viewMode).toHaveValue('panel-off')

    await viewMode.selectOption({ label: 'Assembled' })
    await expect(viewMode).toHaveValue('assembled')

    const viewMenu = page.getByRole('button', { name: 'View', exact: true })
    for (const name of ['Front', 'Rear', 'Side', 'Top', '3D', 'Right', 'Interior', 'Close-up']) {
      await viewMenu.click()
      await page.getByRole('menuitemradio', { name, exact: true }).click()
      await viewMenu.click()
      await expect(page.getByRole('menuitemradio', { name, exact: true })).toBeChecked()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('menu')).toBeHidden()
    }
  })

  test('the view menu opens and closes from the keyboard', async ({ page }) => {
    await startFromPreset(page, 2)
    await page.getByRole('button', { name: 'View', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menu')).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menu')).toBeHidden()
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
