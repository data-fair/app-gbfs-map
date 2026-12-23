import { expect } from '@playwright/test'
import { collectReports, mockApp, test, type MockOptions } from './fixtures'

const CANNOT_RENDER = "Cette visualisation ne peut pas s'afficher. "

const situations: { name: string, options: MockOptions, failing?: string, status?: number, headline?: string, text: string, reported?: boolean }[] = [
  { name: 'aucun jeu sélectionné', options: { datasets: [] }, headline: 'Configuration incomplète. ', text: 'Sélectionnez un jeu de données GBFS.' },
  {
    name: 'aucun jeu lié GBFS',
    options: { withoutFragments: true },
    headline: 'Configuration incomplète. ',
    text: "Aucun jeu lié « stations », « véhicules » ou « zones de circulation » n'a été trouvé : sélectionnez un jeu de données produit par le traitement GBFS."
  },
  { name: 'toutes les couches supprimées', options: {}, failing: '**/api/v1/datasets/*/lines*', text: 'Le jeu de données de cette visualisation est introuvable.' },
  {
    name: 'jeux liés illisibles, sans le signaler',
    options: {},
    failing: '**/api/v1/datasets?partOf=*',
    status: 403,
    text: "Les jeux de données liés n'ont pas pu être chargés. Le jeu sélectionné est peut-être en cours de traitement, réessayez dans quelques minutes.",
    reported: false
  }
]

test.describe('ce qui empêche la carte de s\'afficher', () => {
  for (const { name, options, failing, status = 404, headline = CANNOT_RENDER, text, reported = true } of situations) {
    test(name, async ({ page }) => {
      const reports = collectReports(page)
      await mockApp(page, options)
      if (failing) await page.route(failing, route => route.fulfill({ status, body: 'refused' }))
      await page.goto('/')

      await expect(page.locator('.v-empty-state__text')).toHaveText(text, { timeout: 15000 })
      await expect.poll(() => page.evaluate(() => (window as any).__captureCalled)).toBe(true)
      await expect.poll(() => reports).toEqual(reported ? [headline + text] : [])
      await expect(page.locator('.v-snackbar')).toHaveCount(0)
    })
  }

  test('une seule couche supprimée : la carte reste, avec une notification', async ({ page }) => {
    const reports = collectReports(page)
    await mockApp(page)
    await page.route('**/api/v1/datasets/gbfs-vehicles/lines*', route => route.fulfill({ status: 404, body: 'not found' }))
    await page.goto('/')

    await expect(page.locator('.navigation-side').getByRole('checkbox', { name: 'Stations (3)' })).toBeVisible({ timeout: 15000 })
    await expect(page.getByText('Échec du chargement de la couche « Citiz Grand Poitiers - véhicules »')).toBeVisible()
    expect(reports).toEqual([])
  })

  test('un 404 au rafraîchissement garde les données déjà chargées', async ({ page }) => {
    const reports = collectReports(page)
    await mockApp(page)
    await page.goto('/')
    const panel = page.locator('.navigation-side')
    await expect(panel.getByRole('checkbox', { name: 'Stations (3)' })).toBeVisible({ timeout: 15000 })

    await page.route('**/api/v1/datasets/*/lines*', route => route.fulfill({ status: 404, body: 'not found' }))
    await panel.getByRole('button', { name: 'Rafraîchir les données' }).click()
    await expect(page.locator('.v-snackbar').first()).toBeVisible()
    await expect(panel.getByRole('checkbox', { name: 'Stations (3)' })).toBeVisible()
    expect(reports).toEqual([])
  })
})
