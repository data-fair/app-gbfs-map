import { expect, test } from '@playwright/test'
import type { FeatureCollection } from 'geojson'
import {
  classifyDataset,
  countBy,
  datasetDocUrl,
  familyFromConfig,
  formatDistance,
  formatPercent,
  formFactorColor,
  formFactorLabel,
  fragmentsListUrl,
  gbfsInsertBeforeId,
  isTruncated,
  latestUpdatedAt,
  stationStatus,
  withStationColors,
  withVehicleColors
} from '../../src/composables/gbfs'

test.describe('URLs API', () => {
  test('datasetDocUrl s\'appuie sur apiUrl, jamais sur un chemin relatif', () => {
    expect(datasetDocUrl('https://host/data-fair/api/v1', 'abc')).toBe('https://host/data-fair/api/v1/datasets/abc')
    expect(datasetDocUrl('https://host/data-fair/api/v1/', 'abc')).toBe('https://host/data-fair/api/v1/datasets/abc')
  })

  test('fragmentsListUrl interroge les fragments du jeu de métadonnées', () => {
    expect(fragmentsListUrl('https://host/data-fair/api/v1', 'abc')).toBe('https://host/data-fair/api/v1/datasets?partOf=dataset:abc&size=100&select=id,title,schema')
    expect(fragmentsListUrl('https://host/data-fair/api/v1/', 'abc')).toBe('https://host/data-fair/api/v1/datasets?partOf=dataset:abc&size=100&select=id,title,schema')
  })
})

test.describe('classifyDataset', () => {
  test('classe les trois jeux cartographiés d\'après leur schéma', () => {
    expect(classifyDataset({ schema: [{ key: 'station_id' }, { key: 'num_vehicles_available' }] })).toBe('stations')
    expect(classifyDataset({ schema: [{ key: 'vehicle_id' }, { key: 'form_factor' }] })).toBe('vehicles')
    expect(classifyDataset({ schema: [{ key: 'geometry' }, { key: 'ride_start_allowed' }] })).toBe('geofencing-zones')
  })

  test('l\'ordre importe : un véhicule porte aussi station_id et vehicle_type_id', () => {
    expect(classifyDataset({ schema: [{ key: 'station_id' }, { key: 'vehicle_id' }, { key: 'vehicle_type_id' }] })).toBe('vehicles')
  })

  test('les jeux non cartographiés ne sont classés dans aucun rôle', () => {
    expect(classifyDataset({ schema: [{ key: 'vehicle_type_id' }, { key: 'max_range_meters' }] })).toBeNull()
    expect(classifyDataset({ schema: [{ key: 'plan_id' }, { key: 'currency' }] })).toBeNull()
  })

  test('repli sur le suffixe de titre posé par le traitement', () => {
    expect(classifyDataset({ schema: [], title: 'Citiz - stations' })).toBe('stations')
    expect(classifyDataset({ schema: [], title: 'Citiz - véhicules' })).toBe('vehicles')
    expect(classifyDataset({ schema: [], title: 'Citiz - zones de circulation' })).toBe('geofencing-zones')
  })

  test('un jeu de métadonnées (sans schéma) n\'est classé dans aucun rôle', () => {
    expect(classifyDataset({ schema: [], title: 'Citiz' })).toBeNull()
  })
})

test.describe('famille de jeux', () => {
  test('familyFromConfig classifie les entrées liées du tableau datasets, sans l\'entrée 0', () => {
    const datasets = [
      { id: 'meta', href: 'api/v1/datasets/meta', title: 'Citiz', schema: [] },
      { id: 'stations', href: 'api/v1/datasets/stations', title: 'Citiz - stations', schema: [{ key: 'station_id' }] },
      { id: 'vehicles', href: 'api/v1/datasets/vehicles', title: 'Citiz - véhicules', schema: [{ key: 'vehicle_id' }] },
      { id: 'zones', href: 'api/v1/datasets/zones', title: 'Citiz - zones de circulation', schema: [{ key: 'ride_start_allowed' }] }
    ]
    const family = familyFromConfig(datasets)
    expect(Object.keys(family).sort()).toEqual(['geofencing-zones', 'stations', 'vehicles'])
    expect(family.stations?.id).toBe('stations')
    expect(family.vehicles?.id).toBe('vehicles')
    expect(family['geofencing-zones']?.id).toBe('zones')
  })

  test('familyFromConfig ignore les entrées non reconnues et tolère un tableau absent', () => {
    expect(familyFromConfig([{ id: 'meta' }, { id: 'autre', href: 'x', title: 'Autre jeu', schema: [] }] as any)).toEqual({})
    expect(familyFromConfig(undefined)).toEqual({})
    expect(familyFromConfig([undefined, { id: 's', href: 'x', title: 'S - stations', schema: [] }] as any).stations?.id).toBe('s')
  })

  test('isTruncated compare le total au nombre d\'objets renvoyés', () => {
    expect(isTruncated(10001, 10000)).toBe(true)
    expect(isTruncated(10000, 10000)).toBe(false)
    expect(isTruncated(null, 10)).toBe(false)
    expect(isTruncated(undefined, 10)).toBe(false)
  })
})

test.describe('disponibilité des stations', () => {
  test('classe hors service, inconnue, vide, faible et disponible', () => {
    expect(stationStatus({ is_installed: false, num_vehicles_available: 5 })).toBe('offline')
    expect(stationStatus({ is_renting: false, num_vehicles_available: 5 })).toBe('offline')
    expect(stationStatus({})).toBe('unknown')
    expect(stationStatus({ num_vehicles_available: 0 })).toBe('empty')
    expect(stationStatus({ num_vehicles_available: 1 })).toBe('low')
    expect(stationStatus({ num_vehicles_available: 2 })).toBe('low')
    expect(stationStatus({ num_vehicles_available: 3 })).toBe('available')
  })

  test('withStationColors ajoute l\'état et la couleur sans toucher aux autres propriétés', () => {
    const fc: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: { station_id: 'S1', num_vehicles_available: 0 } },
        { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: { station_id: 'S2', num_vehicles_available: 4 } }
      ] as FeatureCollection['features']
    }
    withStationColors(fc)
    expect(fc.features[0].properties).toMatchObject({ status: 'empty', color: '#D32F2F' })
    expect(fc.features[1].properties).toMatchObject({ status: 'available', color: '#2E7D32' })
    expect(withStationColors(null)).toBeNull()
  })

  test('withVehicleColors colore par catégorie, avec un repli', () => {
    const fc: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: { vehicle_id: 'V1', form_factor: 'scooter' } },
        { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: { vehicle_id: 'V2' } }
      ] as FeatureCollection['features']
    }
    withVehicleColors(fc)
    expect(fc.features[0].properties!.color).toBe('#F4511E')
    expect(fc.features[1].properties!.color).toBe('#607D8B')
    expect(withVehicleColors(null)).toBeNull()
  })

  test('libellés et couleurs des catégories inconnues', () => {
    expect(formFactorColor('bicycle')).toBe('#00897B')
    expect(formFactorColor('tandem')).toBe('#607D8B')
    expect(formFactorLabel('bicycle')).toBe('Vélo')
    expect(formFactorLabel('tandem')).toBe('Non renseigné')
    expect(formFactorLabel(undefined)).toBe('Non renseigné')
  })
})

test.describe('légende et fraîcheur', () => {
  test('countBy compte les valeurs présentes, y compris les vides', () => {
    const fc = {
      type: 'FeatureCollection' as const,
      features: [
        { type: 'Feature' as const, geometry: null as any, properties: { form_factor: 'bicycle' } },
        { type: 'Feature' as const, geometry: null as any, properties: { form_factor: 'bicycle' } },
        { type: 'Feature' as const, geometry: null as any, properties: {} }
      ]
    }
    const counts = countBy(fc, 'form_factor')
    expect(counts.get('bicycle')).toBe(2)
    expect(counts.get('')).toBe(1)
  })

  test('latestUpdatedAt retient la date la plus récente, toutes couches confondues', () => {
    const fc = (dates: string[]): FeatureCollection => ({
      type: 'FeatureCollection',
      features: dates.map(date => ({ type: 'Feature', geometry: null as any, properties: { updated_at: date } }))
    })
    expect(latestUpdatedAt(fc(['2026-08-12T12:47:41.000Z', '2026-08-12T13:00:00.000Z']), fc(['2026-08-12T12:50:00.000Z']))).toBe('2026-08-12T13:00:00.000Z')
    expect(latestUpdatedAt(null, fc([]))).toBeNull()
  })

  test('formatDistance et formatPercent rendent les valeurs GBFS lisibles', () => {
    expect(formatDistance(850)).toBe('850 m')
    expect(formatDistance(12345)).toBe('12.3 km')
    expect(formatDistance(undefined)).toBeNull()
    expect(formatPercent(0.456)).toBe('46 %')
    expect(formatPercent(undefined)).toBeNull()
  })
})

test.describe('gbfsInsertBeforeId', () => {
  const klokantech = [
    { id: 'background', type: 'background' },
    { id: 'water', type: 'fill' },
    { id: 'housenumber', type: 'symbol' },
    { id: 'road_minor', type: 'line' },
    { id: 'railway', type: 'line' },
    { id: 'poi_label', type: 'symbol' },
    { id: 'place_label_city', type: 'symbol' }
  ]

  test('insère au-dessus des routes et ponts, sous les labels du fond de carte', () => {
    expect(gbfsInsertBeforeId(klokantech)).toBe('poi_label')
  })

  test('style sans route ni label : pas de point d\'insertion', () => {
    expect(gbfsInsertBeforeId([{ id: 'background', type: 'background' }])).toBeUndefined()
  })
})
