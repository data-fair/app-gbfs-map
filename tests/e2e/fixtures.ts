/// <reference types="node" />
import { expect, test as base } from '@playwright/test'
import type { Page } from '@playwright/test'

// Les handlers de route de mockApp peuvent être encore en vol à la fin d'un test
// (requêtes de l'app non attendues par le test) : purge silencieuse en teardown,
// sinon Playwright marque le test en échec (« Test ended » while running route callback).
export const test = base.extend({
  page: async ({ page }, use) => {
    await use(page)
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  }
})

/** Info de site minimale lue par createSession sans requête (script _public.js). */
const PUBLIC_SITE_INFO = {
  main: 'http://localhost',
  isAccountMain: true,
  logo: null,
  authMode: 'main',
  owner: { type: 'organization', id: 'orga' },
  theme: {
    colors: {
      primary: '#1976D2',
      secondary: '#424242',
      accent: '#82B1FF'
    },
    // the four session themes, resolved from prefers-color-scheme / forced-colors
    dark: true,
    darkColors: { background: '#121212', surface: '#212121', primary: '#2196F3', secondary: '#90CAF9', accent: '#FFB74D' },
    hc: true,
    hcColors: { background: '#FFFFFF', surface: '#FFFFFF', primary: '#0D47A1', secondary: '#000000', accent: '#BF360C' },
    hcDark: true,
    hcDarkColors: { background: '#000000', surface: '#000000', primary: '#FFEB3B', secondary: '#FFFFFF', accent: '#FFB74D' }
  }
}

/** Style de fond minimal : le dev stack n'a pas de tileserver (comme chez data-fair). */
const MINIMAL_STYLE = {
  version: 8,
  // pas de glyphs : la couche de labels des stations n'est pas ajoutée
  sources: {},
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#eeeeee' } }
  ]
}

export const STATIONS_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [-1.54, 47.205] },
      properties: {
        _id: 'S1',
        station_id: 'S1',
        name: 'Gare Centrale',
        address: '1 place de la Gare',
        post_code: '86000',
        num_vehicles_available: 5,
        num_docks_available: 3,
        capacity: 8,
        is_installed: true,
        is_renting: true,
        is_returning: true,
        vehicle_types_available: 'Vélo (5)',
        last_reported: '2026-08-12T12:45:00.000Z',
        updated_at: '2026-08-12T12:50:00.000Z'
      }
    },
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [-1.52, 47.215] },
      properties: {
        _id: 'S2',
        station_id: 'S2',
        name: 'Mairie',
        num_vehicles_available: 0,
        num_docks_available: 10,
        capacity: 10,
        is_installed: true,
        is_renting: true,
        updated_at: '2026-08-12T12:50:00.000Z'
      }
    },
    {
      // hors service : grise dans la légende et sur la carte
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [-1.53, 47.21] },
      properties: {
        _id: 'S3',
        station_id: 'S3',
        name: 'Parc',
        num_vehicles_available: 4,
        is_renting: false,
        updated_at: '2026-08-12T12:50:00.000Z'
      }
    }
  ]
}

export const VEHICLES_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [-1.535, 47.2] },
      properties: {
        _id: 'V1',
        vehicle_id: 'V1',
        form_factor: 'bicycle',
        propulsion_type: 'electric_assist',
        vehicle_type_name: 'Vélo électrique',
        pricing_plan_name: 'Abonnement',
        current_range_meters: 12500,
        current_fuel_percent: 0.62,
        last_reported: '2026-08-12T12:48:00.000Z',
        updated_at: '2026-08-12T12:50:00.000Z'
      }
    },
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [-1.515, 47.21] },
      properties: {
        _id: 'V2',
        vehicle_id: 'V2',
        form_factor: 'scooter',
        vehicle_type_name: 'Trottinette',
        updated_at: '2026-08-12T12:50:00.000Z'
      }
    }
  ]
}

export const ZONES_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [[[-1.56, 47.19], [-1.5, 47.19], [-1.5, 47.23], [-1.56, 47.23], [-1.56, 47.19]]]
      },
      properties: {
        _id: 'zone-0',
        name: 'Centre-ville',
        ride_start_allowed: true,
        ride_end_allowed: true,
        maximum_speed_kph: 25,
        station_parking: true,
        updated_at: '2026-08-12T12:50:00.000Z'
      }
    }
  ]
}

const DOCS: Record<string, any> = {
  'gbfs-meta': {
    id: 'gbfs-meta',
    href: '/api/v1/datasets/gbfs-meta',
    title: 'Citiz Grand Poitiers',
    relatedDatasets: [
      { id: 'gbfs-stations', title: 'Citiz Grand Poitiers - stations' },
      { id: 'gbfs-vehicles', title: 'Citiz Grand Poitiers - véhicules' },
      { id: 'gbfs-zones', title: 'Citiz Grand Poitiers - zones de circulation' }
    ]
  },
  'gbfs-stations': {
    id: 'gbfs-stations',
    href: '/api/v1/datasets/gbfs-stations',
    title: 'Citiz Grand Poitiers - stations',
    relatedDatasets: [{ id: 'gbfs-meta', title: 'Citiz Grand Poitiers' }],
    schema: [{ key: 'station_id' }, { key: 'name' }, { key: 'num_vehicles_available' }, { key: 'num_docks_available' }]
  },
  'gbfs-vehicles': {
    id: 'gbfs-vehicles',
    href: '/api/v1/datasets/gbfs-vehicles',
    title: 'Citiz Grand Poitiers - véhicules',
    relatedDatasets: [{ id: 'gbfs-meta', title: 'Citiz Grand Poitiers' }],
    schema: [{ key: 'vehicle_id' }, { key: 'form_factor' }, { key: 'vehicle_type_id' }]
  },
  'gbfs-zones': {
    id: 'gbfs-zones',
    href: '/api/v1/datasets/gbfs-zones',
    title: 'Citiz Grand Poitiers - zones de circulation',
    relatedDatasets: [{ id: 'gbfs-meta', title: 'Citiz Grand Poitiers' }],
    schema: [{ key: 'geometry' }, { key: 'ride_start_allowed' }, { key: 'maximum_speed_kph' }]
  }
}

export interface MockOptions {
  /** contenu de configuration.datasets — par défaut le jeu de métadonnées avec famille complète */
  datasets?: any[]
  /** retire les jeux liés du jeu de métadonnées */
  withoutRelated?: boolean
  /** retire une couche de la famille (stations, vehicles ou zones) */
  withoutLayer?: 'stations' | 'vehicles' | 'zones'
}

export async function mockApp (page: Page, options: MockOptions = {}) {
  await mockSite(page)

  const metaDoc = { ...DOCS['gbfs-meta'] }
  if (options.withoutRelated) metaDoc.relatedDatasets = []
  if (options.withoutLayer) {
    const id = `gbfs-${options.withoutLayer}`
    metaDoc.relatedDatasets = (metaDoc.relatedDatasets ?? []).filter((d: any) => d.id !== id)
  }

  await page.addInitScript(({ appConfig }) => {
    (window as any).APPLICATION = {
      id: 'app1',
      title: 'Carte test',
      slug: 'carte-test',
      href: '/api/v1/applications/app1',
      exposedUrl: '/app/app1/',
      apiUrl: '/api/v1',
      wsUrl: '',
      owner: { type: 'organization', id: 'orga' },
      configuration: appConfig
    }
    ;(window as any).__captureCalled = false
    ;(window as any).triggerCapture = () => {
      (window as any).__captureCalled = true
    }
  }, {
    appConfig: {
      datasets: options.datasets ?? [{ id: 'gbfs-meta', href: '/api/v1/datasets/gbfs-meta', title: 'Citiz Grand Poitiers' }]
    }
  })

  await page.route('**/tileserver/styles/klokantech-basic/style.json*', route => route.fulfill({ json: MINIMAL_STYLE }))
  await page.route('**/api/v1/datasets/gbfs-meta', route => route.fulfill({ json: metaDoc }))
  await page.route('**/api/v1/datasets/gbfs-stations', route => route.fulfill({ json: DOCS['gbfs-stations'] }))
  await page.route('**/api/v1/datasets/gbfs-vehicles', route => route.fulfill({ json: DOCS['gbfs-vehicles'] }))
  await page.route('**/api/v1/datasets/gbfs-zones', route => route.fulfill({ json: DOCS['gbfs-zones'] }))
  await page.route('**/api/v1/datasets/gbfs-stations/lines*', route => route.fulfill({ json: STATIONS_GEOJSON }))
  await page.route('**/api/v1/datasets/gbfs-vehicles/lines*', route => route.fulfill({ json: VEHICLES_GEOJSON }))
  await page.route('**/api/v1/datasets/gbfs-zones/lines*', route => route.fulfill({ json: ZONES_GEOJSON }))
}

async function mockSite (page: Page) {
  await page.route('**/simple-directory/api/sites/_public.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.__PUBLIC_SITE_INFO = ${JSON.stringify(PUBLIC_SITE_INFO)};`
  }))
  await page.route('**/simple-directory/api/sites/_theme.css', route => route.fulfill({
    contentType: 'text/css',
    body: ''
  }))
}

/**
 * Clique sur la carte aux coordonnées géographiques données.
 * `empty: true` pour un clic volontairement dans le vide (désélection).
 */
export async function clickMapAt (page: Page, lngLat: [number, number], { empty = false }: { empty?: boolean } = {}) {
  if (empty) {
    await page.waitForFunction(() => window.__MAP__!.loaded())
  } else {
    // les sources GeoJSON sont taillées et rendues de façon asynchrone : sans cette
    // attente, queryRenderedFeatures peut ne rien trouver et le clic est pris pour
    // un clic dans le vide (détail jamais ouvert) — instabilité observée sous charge
    await expect.poll(() => page.evaluate(([lng, lat]) => {
      const m = window.__MAP__!
      return m.queryRenderedFeatures(m.project([lng, lat])).length
    }, lngLat), { timeout: 15000 }).toBeGreaterThan(0)
  }
  const box = (await page.locator('.maplibregl-canvas').boundingBox())!
  const point = await page.evaluate(([lng, lat]) => {
    const p = window.__MAP__!.project([lng, lat])
    return { x: p.x, y: p.y }
  }, lngLat)
  await page.mouse.click(box.x + point.x, box.y + point.y)
}
