<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, LngLatBoundsLike, MapGeoJSONFeature, StyleSpecification } from 'maplibre-gl'
import type { Feature, FeatureCollection, Point } from 'geojson'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/styles/map-controls.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import reactiveSearchParams from '@data-fair/lib-vue/reactive-search-params-global.js'
import { gbfsInsertBeforeId, type StationProperties, type VehicleProperties, type ZoneProperties } from '@/composables/gbfs.js'
import type { Selection } from '@/composables/selection.js'
import { FoldedAttributionControl } from '@/utils/folded-attribution'
import { applyInitialView, readViewParams, resolveInitialView, writeViewParams } from '@/utils/initial-view'

maplibregl.setWorkerUrl(workerUrl)

const props = defineProps({
  stations: { type: Object as PropType<FeatureCollection<Point, StationProperties> | null>, default: null },
  vehicles: { type: Object as PropType<FeatureCollection<Point, VehicleProperties> | null>, default: null },
  zones: { type: Object as PropType<FeatureCollection | null>, default: null },
  styleUrl: { type: String, required: true },
  fitKey: { type: String as PropType<string | null>, default: null },
  showStations: { type: Boolean, default: true },
  showVehicles: { type: Boolean, default: true },
  showZones: { type: Boolean, default: true }
})

const emit = defineEmits<{
  (e: 'ready'): void
  (e: 'select', selection: Selection): void
  (e: 'clear'): void
}>()

const container = ref<HTMLElement>()
let map: maplibregl.Map | null = null
let loaded = false
// distingue le premier chargement d'un rechargement de style (setStyle) :
// ce dernier préserve la caméra maplibre et ne doit pas recentrer sur les données
let initialLoad = true
// les handlers liés à une couche survivent à setStyle : ne les enregistrer qu'une fois
let interactionsBound = false
// un cadrage automatique n'a lieu qu'une fois par famille de jeux, pas à chaque rafraîchissement
let lastFitKey: string | null = null

const ZONES_SOURCE = 'gbfs-zones'
const ZONE_FILL_LAYER = 'gbfs-zones-fill'
const ZONE_LINE_LAYER = 'gbfs-zones-line'
const STATIONS_SOURCE = 'gbfs-stations'
const STATIONS_LAYER = 'gbfs-stations-circle'
const STATIONS_LABELS_LAYER = 'gbfs-stations-labels'
const VEHICLES_SOURCE = 'gbfs-vehicles'
const VEHICLES_LAYER = 'gbfs-vehicles-circle'

const emptyFc = (): FeatureCollection => ({ type: 'FeatureCollection', features: [] })

/* ------------------------------------------------------------------ */
/* Navigation persistée dans l'URL (lng, lat, zoom)                    */
/* ------------------------------------------------------------------ */

// vue complète lue une seule fois au montage : centre/zoom initiaux de la carte
const urlView = readViewParams(reactiveSearchParams)

// the view shown before the first fit (a resize in a background tab) must never reach a shared link
let viewSettled = !!urlView
// debounce : un geste continu (molette, pincement) émet de nombreux moveend, et
// chaque écriture d'URL envoie un stateChange au parent (portail, dashboard)
const persistView = useDebounceFn(() => {
  if (!map || !viewSettled) return
  writeViewParams(reactiveSearchParams, map.getCenter(), map.getZoom())
}, 250)

const stationRadiusExpr = () => ([
  'interpolate', ['linear'], ['zoom'],
  10, 3.5,
  14, 6,
  18, 10
]) as any
const vehicleRadiusExpr = () => ([
  'interpolate', ['linear'], ['zoom'],
  10, 3,
  15, 5.5,
  18, 8
]) as any

function beforeLayerId (): string | undefined {
  // insère les données au-dessus des routes du fond de carte, sous les labels pour rester lisibles
  return gbfsInsertBeforeId(map?.getStyle()?.layers ?? [])
}

function addSourcesAndLayers () {
  if (!map) return
  const before = beforeLayerId()

  const ensureSource = (id: string, data: FeatureCollection) => {
    if (map!.getSource(id)) {
      (map!.getSource(id) as GeoJSONSource).setData(data)
    } else {
      map!.addSource(id, { type: 'geojson', data })
    }
  }
  ensureSource(ZONES_SOURCE, props.zones ?? emptyFc())
  ensureSource(STATIONS_SOURCE, props.stations ?? emptyFc())
  ensureSource(VEHICLES_SOURCE, props.vehicles ?? emptyFc())

  const addLayer = (layer: maplibregl.LayerSpecification, before?: string) => {
    if (map!.getLayer(layer.id)) return
    map!.addLayer(layer, before)
  }

  addLayer({
    id: ZONE_FILL_LAYER,
    type: 'fill',
    source: ZONES_SOURCE,
    layout: { visibility: props.showZones ? 'visible' : 'none' },
    paint: {
      'fill-color': '#7E57C2',
      'fill-opacity': 0.08
    }
  }, before)

  addLayer({
    id: ZONE_LINE_LAYER,
    type: 'line',
    source: ZONES_SOURCE,
    layout: { visibility: props.showZones ? 'visible' : 'none' },
    paint: {
      'line-color': '#7E57C2',
      'line-width': 1.2,
      'line-opacity': 0.7,
      'line-dasharray': [2, 1]
    }
  }, before)

  const style = map.getStyle() as StyleSpecification | undefined
  const hasGlyphs = !!style?.glyphs
  if (hasGlyphs) {
    addLayer({
      id: STATIONS_LABELS_LAYER,
      type: 'symbol',
      source: STATIONS_SOURCE,
      minzoom: 14,
      layout: {
        'text-field': ['get', 'name'],
        'text-size': 11,
        'text-offset': [0, 1.1],
        'text-anchor': 'top',
        'text-optional': true,
        visibility: props.showStations ? 'visible' : 'none'
      },
      paint: {
        'text-halo-color': '#ffffff',
        'text-halo-width': 1.5,
        'text-color': '#333333'
      }
    }, before)
  }

  addLayer({
    id: STATIONS_LAYER,
    type: 'circle',
    source: STATIONS_SOURCE,
    layout: { visibility: props.showStations ? 'visible' : 'none' },
    paint: {
      'circle-color': ['get', 'color'] as any,
      'circle-radius': stationRadiusExpr(),
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 1.5
    }
  }, hasGlyphs ? STATIONS_LABELS_LAYER : before)

  addLayer({
    id: VEHICLES_LAYER,
    type: 'circle',
    source: VEHICLES_SOURCE,
    layout: { visibility: props.showVehicles ? 'visible' : 'none' },
    paint: {
      'circle-color': ['get', 'color'] as any,
      'circle-radius': vehicleRadiusExpr(),
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 1.2
    }
  }, STATIONS_LAYER)

  if (!loaded) {
    loaded = true
    if (initialLoad) {
      initialLoad = false
      // vue de l'URL si présente (lien partagé / rafraîchissement), sinon cadrage sur les données
      if (!urlView) fitData()
    }
    emit('ready')
  }
}

/** Aplati les coordonnées d'une géométrie en liste de positions. */
function featureCoords (geometry: Feature['geometry']): number[][] {
  switch (geometry.type) {
    case 'Point': return [geometry.coordinates]
    case 'MultiPoint': return geometry.coordinates
    case 'LineString': return geometry.coordinates
    case 'MultiLineString': return geometry.coordinates.flat()
    case 'Polygon': return geometry.coordinates.flat()
    case 'MultiPolygon': return geometry.coordinates.flat(2)
    default: return []
  }
}

function dataBounds (): LngLatBoundsLike | null {
  const b = [Infinity, Infinity, -Infinity, -Infinity]
  for (const fc of [props.stations, props.vehicles, props.zones]) {
    for (const feature of fc?.features ?? []) {
      for (const [x, y] of featureCoords(feature.geometry)) {
        if (x < b[0]) b[0] = x
        if (y < b[1]) b[1] = y
        if (x > b[2]) b[2] = x
        if (y > b[3]) b[3] = y
      }
    }
  }
  if (b[0] === Infinity) return null
  return [[b[0], b[1]], [b[2], b[3]]] as LngLatBoundsLike
}

function fitData () {
  if (!map || urlView) return
  const bounds = dataBounds()
  if (!bounds) return
  map.fitBounds(bounds, { padding: 30, maxZoom: 14, duration: 0 })
  viewSettled = true
  lastFitKey = props.fitKey
}

// a tab opened in the background may skip the first fit: do it when the tab shows up
function onVisible () {
  if (!document.hidden && !viewSettled && loaded) fitData()
}

/* ------------------------------------------------------------------ */
/* Sélection                                                           */
/* ------------------------------------------------------------------ */

/** Convertit la feature rendue sous le curseur en sélection pour le panneau. */
function selectionFromFeature (feature: MapGeoJSONFeature): Selection | null {
  const p = feature.properties as Record<string, any>
  switch (feature.layer.id) {
    case VEHICLES_LAYER:
      return { kind: 'vehicle', vehicleId: String(p.vehicle_id ?? p._id ?? ''), vehicle: p as VehicleProperties }
    case STATIONS_LAYER:
      return { kind: 'station', stationId: String(p.station_id ?? p._id ?? ''), station: p as StationProperties }
    case ZONE_FILL_LAYER:
      return { kind: 'zone', zoneId: String(p._id ?? p.name ?? ''), zone: p as ZoneProperties }
    default:
      return null
  }
}

function bindInteractions () {
  if (!map || interactionsBound) return
  interactionsBound = true

  const cursor = (layer: string) => {
    map!.on('mouseenter', layer, () => { if (map) map.getCanvas().style.cursor = 'pointer' })
    map!.on('mouseleave', layer, () => { if (map) map.getCanvas().style.cursor = '' })
  }
  cursor(ZONE_FILL_LAYER)
  cursor(STATIONS_LAYER)
  cursor(VEHICLES_LAYER)

  // un seul handler : la feature la plus haute (véhicule > station > zone) gagne,
  // et un clic sur la carte vide désélectionne
  map.on('click', (e) => {
    const features = map!.queryRenderedFeatures(e.point, {
      layers: [VEHICLES_LAYER, STATIONS_LAYER, ZONE_FILL_LAYER]
    })
    const selection = features[0] ? selectionFromFeature(features[0]) : null
    if (selection) emit('select', selection)
    else emit('clear')
  })
}

onMounted(() => {
  if (!container.value) return
  map = new maplibregl.Map({
    container: container.value,
    style: props.styleUrl,
    attributionControl: false,
    zoomLevelsToOverscale: undefined
  })
  // the shared link, else metropolitan France until the data is fitted
  applyInitialView(map, resolveInitialView({ params: reactiveSearchParams }))
  document.addEventListener('visibilitychange', onVisible)
  if (import.meta.env.DEV) window.__MAP__ = map
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
  map.addControl(new FoldedAttributionControl({ compact: true }), 'bottom-right')
  // toute fin de déplacement (pan, zoom, fitBounds) est reportée dans l'URL
  map.on('moveend', (e) => {
    // a user move settles the view even when nothing could be fitted (empty datasets)
    if (e.originalEvent) viewSettled = true
    persistView()
  })
  // style.load se déclenche au chargement initial et après chaque setStyle (changement de fond)
  map.on('style.load', () => {
    loaded = false
    addSourcesAndLayers()
    bindInteractions()
  })
})

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisible)
  // persiste une éventuelle vue en attente avant de détruire la carte
  persistView.flush()
  map?.remove()
  map = null
  interactionsBound = false
})

watch(() => props.styleUrl, () => {
  map?.setStyle(props.styleUrl)
})

const setVisibility = (layer: string, visible: boolean) => {
  if (map?.getLayer(layer)) map.setLayoutProperty(layer, 'visibility', visible ? 'visible' : 'none')
}

watch(() => props.showStations, (visible) => {
  setVisibility(STATIONS_LAYER, visible)
  setVisibility(STATIONS_LABELS_LAYER, visible)
})
watch(() => props.showVehicles, (visible) => setVisibility(VEHICLES_LAYER, visible))
watch(() => props.showZones, (visible) => {
  setVisibility(ZONE_FILL_LAYER, visible)
  setVisibility(ZONE_LINE_LAYER, visible)
})

function setSourceData (id: string, data: FeatureCollection | null) {
  const source = map?.getSource(id) as GeoJSONSource | undefined
  if (source) source.setData(data ?? emptyFc())
}

// les rafraîchissements changent les données sans changer la famille : ne pas recadrer
watch(() => props.stations, () => setSourceData(STATIONS_SOURCE, props.stations))
watch(() => props.vehicles, () => setSourceData(VEHICLES_SOURCE, props.vehicles))
watch(() => props.zones, () => setSourceData(ZONES_SOURCE, props.zones))

// première donnée disponible, ou données d'une nouvelle famille : un seul cadrage automatique.
// Comparer la clé au dernier cadrage évite de recadrer à chaque rafraîchissement, et évite
// de cadrer sur les anciennes données quand la famille change (elles arrivent après la clé).
// La clé est aussi surveillée : elle peut être posée après les données, et sans ce signal
// le premier cadrage serait manqué (carte laissée à la vue par défaut).
watch(() => [props.stations, props.vehicles, props.zones, props.fitKey], () => {
  if (loaded && lastFitKey !== props.fitKey) fitData()
})
</script>

<template>
  <div
    ref="container"
    class="gbfs-map"
    role="region"
    aria-label="Carte des stations et véhicules en libre-service"
  />
</template>

<style scoped>
.gbfs-map {
  position: absolute;
  inset: 0;
}
</style>
