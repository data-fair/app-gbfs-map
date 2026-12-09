import { expect } from '@playwright/test'
import { clickMapAt, mockApp, test } from './fixtures'

test.describe('app-gbfs-map', () => {
  test('résout la famille de jeux liés et affiche stations, véhicules et zones', async ({ page }) => {
    await mockApp(page)
    await page.goto('/')

    await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 15000 })

    const panel = page.locator('.navigation-side')
    await expect(panel).toBeVisible()
    await expect(panel.getByText('Citiz Grand Poitiers')).toBeVisible()

    // les trois couches de la famille GBFS sont comptées dans la légende
    await expect(panel.getByRole('checkbox', { name: 'Stations (3)' })).toBeVisible({ timeout: 10000 })
    await expect(panel.getByRole('checkbox', { name: 'Véhicules (2)' })).toBeVisible()
    await expect(panel.getByRole('checkbox', { name: 'Zones de circulation (1)' })).toBeVisible()

    // la légende des stations reflète les états présents, pas les états absents
    await expect(panel.getByText('Véhicules disponibles')).toBeVisible()
    await expect(panel.getByText('Aucun véhicule disponible')).toBeVisible()
    await expect(panel.getByText('Station hors service')).toBeVisible()
    // et celle des véhicules, les catégories présentes
    await expect(panel.getByText('Vélo', { exact: true })).toBeVisible()
    await expect(panel.getByText('Trottinette', { exact: true })).toBeVisible()

    // par défaut le panneau est à droite : la carte occupe le bord gauche
    const panelBox = (await panel.boundingBox())!
    const canvasBox = (await page.locator('.maplibregl-canvas').boundingBox())!
    expect(canvasBox.x).toBe(0)
    expect(panelBox.x).toBeGreaterThan(canvasBox.x)

    // la capture data-fair est déclenchée une fois les couches rendues
    await expect.poll(() => page.evaluate(() => (window as any).__captureCalled)).toBe(true)

    // le premier cadrage suit les données, pas la vue par défaut (monde / France)
    await expect.poll(() => page.evaluate(() => {
      const map = window.__MAP__
      if (!map) return null
      const center = map.getCenter()
      return { lng: Math.round(center.lng * 10) / 10, lat: Math.round(center.lat * 10) / 10 }
    })).toEqual({ lng: -1.5, lat: 47.2 })
  })

  test('les interrupteurs de la légende masquent et réaffichent chaque couche', async ({ page }) => {
    await mockApp(page)
    await page.goto('/')

    const panel = page.locator('.navigation-side')
    await expect(panel.getByRole('checkbox', { name: 'Stations (3)' })).toBeVisible({ timeout: 15000 })

    const visibility = (layer: string) => page.evaluate((id) => window.__MAP__!.getLayoutProperty(id, 'visibility'), layer)

    await panel.getByRole('checkbox', { name: 'Véhicules (2)' }).click()
    await expect.poll(() => visibility('gbfs-vehicles-circle')).toBe('none')
    await panel.getByRole('checkbox', { name: 'Véhicules (2)' }).click()
    await expect.poll(() => visibility('gbfs-vehicles-circle')).toBe('visible')

    await panel.getByRole('checkbox', { name: 'Stations (3)' }).click()
    await expect.poll(() => visibility('gbfs-stations-circle')).toBe('none')
    await panel.getByRole('checkbox', { name: 'Stations (3)' }).click()
    await expect.poll(() => visibility('gbfs-stations-circle')).toBe('visible')
  })

  test('le clic sur une station affiche sa disponibilité', async ({ page }) => {
    await mockApp(page)
    await page.goto('/')

    const panel = page.locator('.navigation-side')
    await expect(panel.getByRole('checkbox', { name: 'Stations (3)' })).toBeVisible({ timeout: 15000 })

    await clickMapAt(page, [-1.54, 47.205])
    const details = panel.locator('.gbfs-details')
    await expect(details.getByText('Gare Centrale')).toBeVisible()
    await expect(details.getByText('Véhicules disponibles', { exact: true })).toBeVisible()
    await expect(details.getByText('Bornes libres')).toBeVisible()
    await expect(details.getByText('1 place de la Gare, 86000')).toBeVisible()

    // clic dans le vide : le détail est refermé (les zones couvrent la vue, on les masque)
    await panel.getByRole('checkbox', { name: 'Zones de circulation (1)' }).click()
    await clickMapAt(page, [-1.53, 47.22], { empty: true })
    await expect(panel.getByText('Gare Centrale')).toBeHidden()
  })

  test('le clic sur un véhicule affiche son modèle et son autonomie', async ({ page }) => {
    await mockApp(page)
    await page.goto('/')

    const panel = page.locator('.navigation-side')
    await expect(panel.getByRole('checkbox', { name: 'Véhicules (2)' })).toBeVisible({ timeout: 15000 })

    await clickMapAt(page, [-1.535, 47.2])
    await expect(panel.getByText('Vélo électrique')).toBeVisible()
    await expect(panel.getByText('12.5 km')).toBeVisible()
    await expect(panel.getByText('62 %')).toBeVisible()
  })

  test('le clic sur une zone de circulation affiche ses règles', async ({ page }) => {
    await mockApp(page)
    await page.goto('/')

    const panel = page.locator('.navigation-side')
    await expect(panel.getByRole('checkbox', { name: 'Zones de circulation (1)' })).toBeVisible({ timeout: 15000 })

    await clickMapAt(page, [-1.55, 47.22])
    await expect(panel.getByText('Centre-ville')).toBeVisible()
    await expect(panel.getByText('Départ autorisé')).toBeVisible()
    await expect(panel.getByText('25 km/h')).toBeVisible()
  })

  test('signale une configuration sans jeu lié GBFS', async ({ page }) => {
    await mockApp(page, { withoutFragments: true })
    await page.goto('/')

    await expect(page.getByText(/Aucun jeu lié/)).toBeVisible({ timeout: 10000 })
  })

  test('une famille partielle (stations seules) reste exploitable', async ({ page }) => {
    await mockApp(page, { withoutLayer: 'vehicles' })
    await page.goto('/')

    const panel = page.locator('.navigation-side')
    await expect(panel.getByRole('checkbox', { name: 'Stations (3)' })).toBeVisible({ timeout: 15000 })
    await expect(panel.getByRole('checkbox', { name: 'Véhicules (0)' })).toBeDisabled()
  })

  test('restaure la vue de l\'URL puis reporte la navigation', async ({ page }) => {
    await mockApp(page)
    await page.goto('/?lng=-1.53&lat=47.205&zoom=12')

    await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 15000 })
    await expect(page.locator('.navigation-side').getByRole('checkbox', { name: 'Stations (3)' })).toBeVisible()

    const view = () => page.evaluate(() => {
      const m = window.__MAP__
      return m ? { lng: m.getCenter().lng, lat: m.getCenter().lat, zoom: m.getZoom() } : null
    })
    await expect.poll(view).not.toBeNull()
    const initial = await view()
    expect(initial!.lng).toBeCloseTo(-1.53, 5)
    expect(initial!.lat).toBeCloseTo(47.205, 5)
    expect(initial!.zoom).toBeCloseTo(12, 2)

    await page.evaluate(() => window.__MAP__!.jumpTo({ center: [-1.54, 47.2], zoom: 13 }))
    await expect.poll(() => page.evaluate(() => {
      const params = new URLSearchParams(window.location.search)
      return {
        lng: Number(params.get('lng')),
        lat: Number(params.get('lat')),
        zoom: Number(params.get('zoom'))
      }
    })).toEqual({ lng: -1.54, lat: 47.2, zoom: 13 })

    await page.reload()
    await expect(page.locator('.navigation-side').getByRole('checkbox', { name: 'Stations (3)' })).toBeVisible({ timeout: 15000 })
    const reloaded = await view()
    expect(reloaded!.lng).toBeCloseTo(-1.54, 5)
    expect(reloaded!.lat).toBeCloseTo(47.2, 5)
    expect(reloaded!.zoom).toBeCloseTo(13, 2)
  })

  test('le bouton de rafraîchissement relit les jeux', async ({ page }) => {
    let stationsRequests = 0
    await mockApp(page)
    page.on('request', (request) => {
      if (request.url().includes('/gbfs-stations/lines')) stationsRequests++
    })
    await page.goto('/')

    const panel = page.locator('.navigation-side')
    await expect(panel.getByRole('checkbox', { name: 'Stations (3)' })).toBeVisible({ timeout: 15000 })
    expect(stationsRequests).toBe(1)

    await panel.getByRole('button', { name: 'Rafraîchir les données' }).click()
    await expect.poll(() => stationsRequests).toBe(2)
  })

  test('mobile : bottom nav pour la légende et le détail', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 800 })
    await mockApp(page)
    await page.goto('/')

    await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 15000 })
    const nav = page.locator('.v-bottom-navigation')
    await expect(nav).toBeVisible()
    await expect(page.locator('.navigation-side')).toHaveCount(0)

    // la carte laisse la place à la barre de navigation (56 px)
    const canvasBox = (await page.locator('.maplibregl-canvas').boundingBox())!
    expect(Math.round(canvasBox.height)).toBe(800 - 56)

    await nav.getByRole('button', { name: 'Légende' }).click()
    await expect(page.getByRole('checkbox', { name: 'Stations (3)' })).toBeVisible()

    // la feuille de légende couvre le bas de la carte : la refermer avant de cliquer
    await nav.getByRole('button', { name: 'Légende' }).click()
    await expect(page.locator('.v-bottom-sheet')).toBeHidden()

    // le clic sur la carte ouvre la feuille sur le détail
    await clickMapAt(page, [-1.54, 47.205])
    await expect(page.locator('.v-bottom-sheet').getByText('Gare Centrale')).toBeVisible()
  })

  test('pousse la famille de jeux liés dans la configuration (mode brouillon)', async ({ page }) => {
    await mockApp(page)

    // page parente jouant le rôle de data-fair en mode brouillon : dans une iframe
    // window.parent !== window, donc l'app poste réellement ses mises à jour de config
    await page.route('**/draft-parent*', route => route.fulfill({
      contentType: 'text/html',
      body: '<!DOCTYPE html><html><body><iframe src="/" style="width:100%;height:100vh;border:0"></iframe></body></html>'
    }))
    await page.addInitScript(() => {
      ;(window as any).__setConfigs = []
      window.addEventListener('message', (event) => {
        if ((event.data as any)?.type === 'set-config') (window as any).__setConfigs.push(event.data.content)
      })
    })
    await page.goto('/draft-parent')

    await expect.poll(() => page.evaluate(() =>
      ((window as any).__setConfigs as any[]).find(c => c.field === 'datasets')?.value?.map((d: any) => d.id)
    )).toEqual(['gbfs-meta', 'gbfs-stations', 'gbfs-vehicles', 'gbfs-zones'])
  })
})
