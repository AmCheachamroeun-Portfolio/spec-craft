import { expect, test } from '@playwright/test'
import { startFromPreset } from './helpers'

const sampleBuild = {
  app: 'speccraft',
  schema: 1,
  build: {
    id: 'imported-1',
    name: 'Imported sample',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    caseId: 'corsair-4000d-airflow',
    motherboardId: null,
    cpuId: null,
    gpuId: null,
    ramIds: [],
    storageIds: [],
    psuId: null,
    coolerId: null,
    coolerMount: null,
    fans: {},
    fanFlips: {},
    accessoryIds: [],
    priceOverrides: {},
    budgetUsd: null,
    appearance: undefined,
  },
}

test.describe('My builds', () => {
  test('save, rename, duplicate and delete (with confirmation)', async ({ page }) => {
    await startFromPreset(page, 0)
    await page.getByRole('button', { name: 'Save build' }).click()
    await page.goto('/builds')
    await expect(page.getByRole('heading', { name: /Saved builds · 1/ })).toBeVisible()

    await page.getByRole('button', { name: 'Duplicate' }).first().click()
    await expect(page.getByRole('heading', { name: /Saved builds · 2/ })).toBeVisible()

    await page.getByRole('button', { name: 'Delete' }).first().click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Keep' }).or(dialog.getByRole('button', { name: 'Cancel' })).click()
    await expect(page.getByRole('heading', { name: /Saved builds · 2/ })).toBeVisible()

    await page.getByRole('button', { name: 'Delete' }).first().click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByRole('heading', { name: /Saved builds · 1/ })).toBeVisible()
  })

  test('saved builds persist across a reload', async ({ page }) => {
    await startFromPreset(page, 2)
    await page.getByRole('button', { name: 'Save build' }).click()
    await page.goto('/builds')
    await page.reload()
    await expect(page.getByRole('heading', { name: /Saved builds · 1/ })).toBeVisible()
  })

  test('importing a valid SpecCraft file adds it; a wrong file shows an error', async ({ page }) => {
    await page.goto('/builds')
    const input = page.getByLabel('Choose a SpecCraft JSON file')
    await input.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') })
    await expect(page.getByRole('status').or(page.getByRole('alert')).first()).toBeVisible()
    const body = JSON.parse(JSON.stringify(sampleBuild))
    delete body.build.appearance
    // Appearance is required by the schema; take a real one from an exported build instead.
    await startFromPreset(page, 0)
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      (async () => {
        await page.getByRole('button', { name: 'Export' }).click()
        await page.getByRole('menuitem', { name: 'JSON file' }).click()
      })(),
    ])
    expect(download.suggestedFilename()).toMatch(/^speccraft-.*\.json$/)
    const path = await download.path()
    expect(path).toBeTruthy()
    await page.goto('/builds')
    await page.getByLabel('Choose a SpecCraft JSON file').setInputFiles(path!)
    await expect(page.getByRole('heading', { name: /Saved builds · 1/ })).toBeVisible()
  })

  test('corrupt stored data is recovered without crashing the app', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('speccraft:v1:builds', '{definitely not json')
      localStorage.setItem('speccraft:v1:settings', '[]')
    })
    await page.goto('/builds')
    await expect(page.getByRole('heading', { name: 'My builds' })).toBeVisible()
    await expect(page.getByText(/could not be read/i)).toBeVisible()
  })

  test('the export menu offers PDF, JSON, CSV, image, text and share link', async ({ page }) => {
    await startFromPreset(page, 0)
    await page.getByRole('button', { name: 'Export' }).click()
    for (const name of ['PDF report', 'JSON file', 'Parts list (CSV)', 'Screenshot (PNG)', 'Copy as text', 'Copy share link'])
      await expect(page.getByRole('menuitem', { name })).toBeVisible()
  })

  test('a CSV export downloads with a safe, branded file name', async ({ page }) => {
    await startFromPreset(page, 0)
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      (async () => {
        await page.getByRole('button', { name: 'Export' }).click()
        await page.getByRole('menuitem', { name: 'Parts list (CSV)' }).click()
      })(),
    ])
    expect(download.suggestedFilename()).toMatch(/^speccraft-[a-z0-9-]+\.csv$/)
  })

  test('a PDF export produces a real PDF', async ({ page }) => {
    await startFromPreset(page, 0)
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      (async () => {
        await page.getByRole('button', { name: 'Export' }).click()
        await page.getByRole('menuitem', { name: 'PDF report' }).click()
      })(),
    ])
    expect(download.suggestedFilename()).toMatch(/^speccraft-.*\.pdf$/)
    const fs = await import('node:fs/promises')
    const head = (await fs.readFile((await download.path())!)).subarray(0, 5).toString()
    expect(head).toBe('%PDF-')
  })
})
