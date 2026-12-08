import type { FeatureCollection } from 'geojson'
import { fetchJson } from './http.js'

/**
 * Types et helpers du domaine GBFS produit par processing-gbfs :
 * - 1 jeu « métadonnées » sans données, porteur des fichiers du service en pièces jointes
 * - des jeux liés déclarés dans relatedDatasets : stations, véhicules, zones de circulation,
 *   et éventuellement types de véhicules et tarifs (non cartographiés ici)
 *
 * Les jeux sont des jeux REST entièrement remplacés à chaque exécution du traitement :
 * l'application relit les jeux, elle ne parle jamais directement au service GBFS.
 */

export interface LinkedRef {
  id: string
  href: string
  title: string
  /** schéma du jeu lié, porté par les entrées poussées dans configuration.datasets pour rester classifiables en mode draft */
  schema?: Array<{ key?: string }>
}

export type ResourceKind = 'stations' | 'vehicles' | 'geofencing-zones'

/** Couches affichables, telles que l'utilisateur les active ou les masque dans la légende. */
export type LayerKind = 'stations' | 'vehicles' | 'zones'

/**
 * Champs caractéristiques de chaque rôle, dans l'ordre de priorité.
 * Un véhicule porte aussi `station_id` et `vehicle_type_id` : il doit être classé avant
 * les stations et les types de véhicules, et les zones avant tout le reste (leur
 * géométrie n'est pas un point).
 */
const KIND_FIELDS: [ResourceKind, string[]][] = [
  ['geofencing-zones', ['ride_start_allowed', 'ride_through_allowed']],
  ['vehicles', ['vehicle_id']],
  ['stations', ['station_id', 'num_vehicles_available']]
]

/** Détecte le rôle d'un jeu d'après son schéma (les titres peuvent être renommés par l'exploitant). */
export function classifyDataset (doc: { schema?: Array<{ key?: string }>, title?: string }): ResourceKind | null {
  const keys = new Set((doc.schema ?? []).map(p => p.key).filter(Boolean))
  for (const [kind, fields] of KIND_FIELDS) {
    if (fields.some(f => keys.has(f))) return kind
  }
  // repli : suffixe de titre posé par le traitement (« Service - stations », etc.)
  const title = (doc.title ?? '').toLowerCase()
  if (title.endsWith('- stations')) return 'stations'
  if (title.endsWith('- véhicules')) return 'vehicles'
  if (title.endsWith('- zones de circulation')) return 'geofencing-zones'
  return null
}

/**
 * Classifie les jeux liés référencés dans configuration.datasets (entrées d'index ≥ 1 ;
 * l'entrée 0 est le jeu de métadonnées sélectionné). Ces entrées sont écrites uniquement
 * par postMessage (use-family), jamais éditées dans le formulaire.
 */
export function familyFromConfig (
  datasets: Array<LinkedRef | undefined> | undefined
): Partial<Record<ResourceKind, LinkedRef>> {
  const family: Partial<Record<ResourceKind, LinkedRef>> = {}
  for (const entry of (datasets ?? []).slice(1)) {
    if (!entry?.id && !entry?.href) continue
    const kind = classifyDataset(entry)
    if (kind && !family[kind]) family[kind] = entry
  }
  return family
}

/**
 * URL d'un document de jeu de données.
 *
 * `apiUrl` (injecté par le proxy data-fair et par le dev-server) est la seule base
 * fiable : l'application est servie sous `/app/{id}`, où une URL relative `api/v1/...`
 * partirait sur `/app/api/v1/...`.
 */
export function datasetDocUrl (apiUrl: string, id: string): string {
  return `${apiUrl.replace(/\/$/, '')}/datasets/${encodeURIComponent(id)}`
}

/**
 * Jeux rattachés au jeu de métadonnées par le mécanisme de fragments de data-fair
 * (`partOf`), quand le traitement regroupe la famille. La liste renvoie déjà le schéma
 * de chaque fragment, ce qui suffit à les classer.
 */
export function fragmentsListUrl (apiUrl: string, parentId: string): string {
  return `${apiUrl.replace(/\/$/, '')}/datasets?partOf=dataset:${encodeURIComponent(parentId)}&size=100&select=id,title,schema`
}

/* ------------------------------------------------------------------ */
/* Chargement des couches géographiques                                */
/* ------------------------------------------------------------------ */

const API_SIZE = 10000

export interface GeoJsonLayer {
  collection: FeatureCollection
  /** total de lignes côté serveur, quand l'API le renvoie */
  total: number | null
  /** l'API a renvoyé moins d'objets que le total (plafond de pagination atteint) */
  truncated: boolean
}

export const isTruncated = (total: number | null | undefined, count: number): boolean =>
  typeof total === 'number' && total > count

export async function loadGeoJson (href: string): Promise<GeoJsonLayer> {
  const result = await fetchJson<FeatureCollection & { total?: number }>(
    `${href}/lines?format=geojson&size=${API_SIZE}`)
  result.features = (result.features ?? []).filter(f => f.geometry)
  const total = typeof result.total === 'number' ? result.total : null
  return { collection: result, total, truncated: isTruncated(total, result.features.length) }
}

/** Point d'insertion des couches GBFS : au-dessus de la dernière couche « line », sous les labels suivants. */
export function gbfsInsertBeforeId (layers: ReadonlyArray<{ id: string, type: string }>): string | undefined {
  let lastLine = -1
  layers.forEach((l, i) => { if (l.type === 'line') lastLine = i })
  return layers.slice(lastLine + 1).find(l => l.type === 'symbol')?.id
}

/* ------------------------------------------------------------------ */
/* Disponibilité et couleurs                                           */
/* ------------------------------------------------------------------ */

export interface StationProperties {
  _id?: string
  station_id?: string
  name?: string
  short_name?: string
  address?: string
  post_code?: string
  capacity?: number
  parking_type?: string
  is_virtual_station?: boolean
  contact_phone?: string
  rental_methods?: string | string[]
  num_vehicles_available?: number
  num_vehicles_disabled?: number
  num_docks_available?: number
  num_docks_disabled?: number
  vehicle_types_available?: string
  is_installed?: boolean
  is_renting?: boolean
  is_returning?: boolean
  last_reported?: string
  updated_at?: string
}

export interface VehicleProperties {
  _id?: string
  vehicle_id?: string
  station_id?: string
  vehicle_type_id?: string
  vehicle_type_name?: string
  form_factor?: string
  propulsion_type?: string
  make?: string
  model?: string
  current_range_meters?: number
  current_fuel_percent?: number
  is_reserved?: boolean
  is_disabled?: boolean
  pricing_plan_name?: string
  vehicle_equipment?: string | string[]
  available_until?: string
  last_reported?: string
  updated_at?: string
}

export interface ZoneProperties {
  _id?: string
  name?: string
  start?: string
  end?: string
  vehicle_type_ids?: string
  ride_start_allowed?: boolean
  ride_end_allowed?: boolean
  ride_through_allowed?: boolean
  maximum_speed_kph?: number
  station_parking?: boolean
  updated_at?: string
}

export type StationStatus = 'available' | 'low' | 'empty' | 'offline' | 'unknown'

export const STATION_COLORS: Record<StationStatus, string> = {
  available: '#2E7D32',
  low: '#F57C00',
  empty: '#D32F2F',
  offline: '#9E9E9E',
  unknown: '#607D8B'
}

export const STATION_LABELS: Record<StationStatus, string> = {
  available: 'Véhicules disponibles',
  low: 'Moins de 3 véhicules',
  empty: 'Aucun véhicule disponible',
  offline: 'Station hors service',
  unknown: 'Disponibilité inconnue'
}

/**
 * État d'une station, par ordre de priorité :
 * hors service (non déployée ou location impossible), disponibilité inconnue (pas de
 * station_status), aucun véhicule, moins de 3 véhicules, disponible.
 */
export function stationStatus (properties: StationProperties): StationStatus {
  if (properties.is_installed === false || properties.is_renting === false) return 'offline'
  const available = properties.num_vehicles_available
  if (typeof available !== 'number') return 'unknown'
  if (available <= 0) return 'empty'
  if (available < 3) return 'low'
  return 'available'
}

export const FORM_FACTOR_COLORS: Record<string, string> = {
  bicycle: '#00897B',
  cargo_bicycle: '#00695C',
  car: '#5E35B1',
  moped: '#6D4C41',
  scooter: '#F4511E',
  scooter_seated: '#FB8C00',
  scooter_standing: '#E64A19',
  other: '#757575'
}

export const FORM_FACTOR_LABELS: Record<string, string> = {
  bicycle: 'Vélo',
  cargo_bicycle: 'Vélo cargo',
  car: 'Voiture',
  moped: 'Cyclomoteur',
  scooter: 'Trottinette',
  scooter_seated: 'Trottinette avec selle',
  scooter_standing: 'Trottinette sans selle',
  other: 'Autre'
}

export const UNKNOWN_VEHICLE_COLOR = '#607D8B'

/** Entrée de légende : une couleur, un libellé et le nombre d'objets concernés. */
export interface LegendEntry {
  key: string
  label: string
  color: string
  count: number
}

export const formFactorColor = (formFactor?: string): string =>
  (formFactor && FORM_FACTOR_COLORS[formFactor]) || UNKNOWN_VEHICLE_COLOR

export const formFactorLabel = (formFactor?: string): string =>
  (formFactor && FORM_FACTOR_LABELS[formFactor]) || 'Non renseigné'

/** Ajoute `status` et `color` aux stations, pour la carte et la légende. */
export function withStationColors (fc: FeatureCollection | null): FeatureCollection | null {
  if (!fc) return fc
  for (const feature of fc.features) {
    const props = feature.properties as StationProperties | null
    if (!props) continue
    const status = stationStatus(props)
    ;(props as Record<string, unknown>).status = status
    ;(props as Record<string, unknown>).color = STATION_COLORS[status]
  }
  return fc
}

/** Ajoute `color` aux véhicules, d'après leur catégorie. */
export function withVehicleColors (fc: FeatureCollection | null): FeatureCollection | null {
  if (!fc) return fc
  for (const feature of fc.features) {
    const props = feature.properties as VehicleProperties | null
    if (!props) continue
    ;(props as Record<string, unknown>).color = formFactorColor(props.form_factor)
  }
  return fc
}

/** Compte les valeurs d'une propriété, pour les entrées de légende effectivement présentes. */
export function countBy (fc: FeatureCollection | null, field: string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const feature of fc?.features ?? []) {
    const value = String((feature.properties as Record<string, unknown> | null)?.[field] ?? '')
    counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  return counts
}

/* ------------------------------------------------------------------ */
/* Fraîcheur et mise en forme                                          */
/* ------------------------------------------------------------------ */

/**
 * Instant le plus récent publié par les jeux (`updated_at`, la date de production du
 * flux GBFS lue par le traitement). Les dates sont des chaînes ISO comparables.
 */
export function latestUpdatedAt (...collections: Array<FeatureCollection | null | undefined>): string | null {
  let latest: string | null = null
  for (const fc of collections) {
    for (const feature of fc?.features ?? []) {
      const value = (feature.properties as Record<string, unknown> | null)?.updated_at
      if (typeof value === 'string' && value && (!latest || value > latest)) latest = value
    }
  }
  return latest
}

/** Rend un nombre de mètres lisible (autonomie). */
export function formatDistance (meters?: number | null): string | null {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return null
  return meters >= 1000 ? `${Math.round(meters / 100) / 10} km` : `${Math.round(meters)} m`
}

/** Rend un ratio 0–1 publié par GBFS en pourcentage. */
export function formatPercent (value?: number | null): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return `${Math.round(value * 100)} %`
}
