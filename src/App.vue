<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import type { FeatureCollection, Point } from 'geojson'
import { useI18n } from 'vue-i18n'
import DfApplicationError from '@data-fair/lib-vuetify/application-error.vue'
import DfUiNotif from '@data-fair/lib-vuetify/ui-notif.vue'
import { useUiNotif } from '@data-fair/lib-vue/ui-notif.js'
import { useConfig } from './composables/config'
import { useFamily } from './composables/use-family'
import {
  countBy,
  FORM_FACTOR_COLORS,
  FORM_FACTOR_LABELS,
  latestUpdatedAt,
  loadGeoJson,
  STATION_COLORS,
  STATION_LABELS,
  withStationColors,
  withVehicleColors,
  type LayerKind,
  type LegendEntry,
  type LinkedRef,
  type ResourceKind,
  type StationProperties,
  type VehicleProperties
} from './composables/gbfs'
import type { Selection } from './composables/selection'
import MapWrapper from './components/map-wrapper.vue'

const { t } = useI18n()
const { error } = useConfig()
const { sendUiNotif } = useUiNotif()
const family = useFamily()

/* ------------------------------------------------------------------ */
/* Fond de carte (fixe : aucune configuration à renseigner)            */
/* ------------------------------------------------------------------ */

const styleUrl = `${window.location.origin}/tileserver/styles/klokantech-basic/style.json`

/* ------------------------------------------------------------------ */
/* Chargement des couches                                              */
/* ------------------------------------------------------------------ */

type LayerStatus = 'idle' | 'loading' | 'done' | 'error' | 'notFound'

const stations = shallowRef<FeatureCollection<Point, StationProperties> | null>(null)
const vehicles = shallowRef<FeatureCollection<Point, VehicleProperties> | null>(null)
const zones = shallowRef<FeatureCollection | null>(null)
const stationsStatus = ref<LayerStatus>('idle')
const vehiclesStatus = ref<LayerStatus>('idle')
const zonesStatus = ref<LayerStatus>('idle')
const refreshing = ref(false)
const refreshTick = ref(0)
let lastLoadedAt = 0

// couches activées par l'utilisateur (pas de configuration : réglage de session)
const showStations = ref(true)
const showVehicles = ref(true)
const showZones = ref(true)

async function loadLayer (
  dataset: LinkedRef | null | undefined,
  kind: ResourceKind,
  target: Ref<any>,
  status: Ref<LayerStatus>
) {
  if (!dataset?.href) {
    target.value = null
    status.value = 'done'
    return
  }
  status.value = 'loading'
  try {
    const { collection, truncated } = await loadGeoJson(dataset.href)
    target.value = kind === 'stations'
      ? withStationColors(collection)
      : kind === 'vehicles'
        ? withVehicleColors(collection)
        : collection
    if (truncated) {
      sendUiNotif({
        type: 'warning',
        msg: `La couche « ${dataset.title} » est incomplète : seuls les ${collection.features.length} premiers objets sont affichés.`
      })
    }
    status.value = 'done'
  } catch (err: any) {
    if (err?.status === 404) {
      status.value = 'notFound'
      return
    }
    status.value = 'error'
    notifLayerError(dataset, err)
  }
}

function notifLayerError (dataset: LinkedRef, error?: any) {
  sendUiNotif({ type: 'error', msg: `Échec du chargement de la couche « ${dataset.title} »`, error })
}

// surveille le href (et non l'objet) : l'echo set-config du draft renvoie un nouvel objet
// à chaque sauvegarde, ce qui relancerait inutilement le téléchargement des couches.
// refreshTick recharge les jeux sans changer de famille.
watch(() => [family.stationsDataset.value?.href, refreshTick.value], () =>
  loadLayer(family.stationsDataset.value, 'stations', stations, stationsStatus), { immediate: true })
watch(() => [family.vehiclesDataset.value?.href, refreshTick.value], () =>
  loadLayer(family.vehiclesDataset.value, 'vehicles', vehicles, vehiclesStatus), { immediate: true })
watch(() => [family.zonesDataset.value?.href, refreshTick.value], () =>
  loadLayer(family.zonesDataset.value, 'geofencing-zones', zones, zonesStatus), { immediate: true })

/** Les trois chargements sont terminés (succès ou échec). */
const layersSettled = computed(() =>
  [stationsStatus.value, vehiclesStatus.value, zonesStatus.value].every(status => status !== 'idle' && status !== 'loading') &&
  // tant que la famille n'est pas résolue, un `href` encore absent n'est pas un état final
  (family.resolved.value || !!family.error.value ||
    !!family.stationsDataset.value?.href || !!family.vehiclesDataset.value?.href || !!family.zonesDataset.value?.href))

// every configured layer was deleted: nothing to draw; the others are only notified
const layersNotFound = computed(() => {
  const statuses = [
    family.stationsDataset.value && stationsStatus.value,
    family.vehiclesDataset.value && vehiclesStatus.value,
    family.zonesDataset.value && zonesStatus.value
  ].filter(Boolean)
  // a refresh keeps the features already loaded
  return layersSettled.value && !stations.value && !vehicles.value && !zones.value &&
    !!statuses.length && statuses.every(status => status === 'notFound')
})

watch(layersSettled, (settled) => {
  if (!settled) return
  if (!layersNotFound.value) {
    if (stationsStatus.value === 'notFound') notifLayerError(family.stationsDataset.value!)
    if (vehiclesStatus.value === 'notFound') notifLayerError(family.vehiclesDataset.value!)
    if (zonesStatus.value === 'notFound') notifLayerError(family.zonesDataset.value!)
  }
  lastLoadedAt = Date.now()
  if (refreshing.value) refreshing.value = false
}, { immediate: true })

function refresh () {
  if (refreshing.value || applicationError.value) return
  refreshing.value = true
  refreshTick.value++
}

// rafraîchissement automatique : les jeux sont remplacés à chaque exécution du
// traitement (toutes les 5 à 15 minutes en pratique). On ne recharge pas un onglet caché.
const REFRESH_MS = 5 * 60 * 1000
const onVisibility = () => {
  if (document.visibilityState === 'visible' && Date.now() - lastLoadedAt > REFRESH_MS) refresh()
}
document.addEventListener('visibilitychange', onVisibility)
const refreshTimer = setInterval(() => {
  if (document.visibilityState === 'visible') refresh()
}, REFRESH_MS)
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibility)
  clearInterval(refreshTimer)
})

/* ------------------------------------------------------------------ */
/* Légende et compteurs                                                */
/* ------------------------------------------------------------------ */

const stationCount = computed(() => stations.value?.features.length ?? 0)
const vehicleCount = computed(() => vehicles.value?.features.length ?? 0)
const zoneCount = computed(() => zones.value?.features.length ?? 0)

const stationLegend = computed<LegendEntry[]>(() => {
  const counts = countBy(stations.value, 'status')
  return (['available', 'low', 'empty', 'offline', 'unknown'] as const)
    .filter(status => (counts.get(status) ?? 0) > 0)
    .map(status => ({ key: status, label: STATION_LABELS[status], color: STATION_COLORS[status], count: counts.get(status) ?? 0 }))
})

const vehicleLegend = computed<LegendEntry[]>(() => {
  const counts = countBy(vehicles.value, 'form_factor')
  return [...counts.entries()]
    .map(([formFactor, count]) => ({
      key: formFactor || 'unknown',
      label: formFactor ? FORM_FACTOR_LABELS[formFactor] ?? formFactor : 'Non renseigné',
      color: (formFactor && FORM_FACTOR_COLORS[formFactor]) || '#607D8B',
      count
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'))
})

const lastUpdated = computed(() => latestUpdatedAt(stations.value, vehicles.value, zones.value))

/* ------------------------------------------------------------------ */
/* Sélection                                                           */
/* ------------------------------------------------------------------ */

const selection = ref<Selection | null>(null)

function select (value: Selection) {
  selection.value = value
}

function clear () {
  selection.value = null
}

function toggleLayer (kind: LayerKind) {
  if (kind === 'stations') showStations.value = !showStations.value
  else if (kind === 'vehicles') showVehicles.value = !showVehicles.value
  else showZones.value = !showZones.value
}

watch(() => family.metadataDataset.value?.id, () => {
  selection.value = null
})

/* ------------------------------------------------------------------ */
/* États d'erreur et capture                                           */
/* ------------------------------------------------------------------ */

const mapReady = ref(false)

/** What keeps the map from being displayed, props of the shared error component. */
const applicationError = computed(() => {
  if (error.value) return { kind: 'incompleteConfig', detail: t(error.value) } as const
  if (layersNotFound.value) return { kind: 'datasetNotFound' } as const
  const hasLayers = stationCount.value > 0 || vehicleCount.value > 0 || zoneCount.value > 0 ||
    !!family.stationsDataset.value || !!family.vehiclesDataset.value || !!family.zonesDataset.value
  // l'erreur de résolution n'est affichée que si la configuration n'a pas déjà des couches ;
  // rights of the visitor or temporary failure: shown, never reported
  if (family.error.value && !hasLayers) return { message: t('metadataUnavailable'), report: false }
  if (family.resolved.value && !hasLayers) return { kind: 'incompleteConfig', detail: t('noLayers') } as const
  return null
})

const title = computed(() => family.metadataDataset.value?.title || 'Libre-service')

let captureCalled = false
watch([mapReady, layersSettled, applicationError], () => {
  if (captureCalled) return
  // configuration inexploitable : capturer quand même pour ne pas attendre le timeout du service
  if (applicationError.value) {
    captureCalled = true
    window.triggerCapture?.(false)
    return
  }
  if (mapReady.value && layersSettled.value) {
    captureCalled = true
    // laisse passer le fitBounds déclenché par l'arrivée des données
    requestAnimationFrame(() => window.triggerCapture?.(false))
  }
}, { immediate: true })
</script>

<template>
  <v-app>
    <v-main>
      <div
        v-if="applicationError"
        class="empty-wrap"
      >
        <DfApplicationError v-bind="applicationError" />
      </div>
      <MapWrapper
        v-else
        :stations="stations"
        :vehicles="vehicles"
        :zones="zones"
        :style-url="styleUrl"
        :fit-key="layersSettled ? family.metadataDataset.value?.id ?? null : null"
        :title="title"
        :last-updated="lastUpdated"
        :station-count="stationCount"
        :vehicle-count="vehicleCount"
        :zone-count="zoneCount"
        :show-stations="showStations"
        :show-vehicles="showVehicles"
        :show-zones="showZones"
        :station-legend="stationLegend"
        :vehicle-legend="vehicleLegend"
        :refreshing="refreshing"
        :selection="selection"
        panel-position="right"
        :large-panel="false"
        @ready="mapReady = true"
        @select="select"
        @clear="clear"
        @toggle-layer="toggleLayer"
        @refresh="refresh"
      />
    </v-main>
    <DfUiNotif v-if="!applicationError" />
  </v-app>
</template>

<i18n lang="yaml">
fr:
  noConfig: Cette application n'est pas encore configurée.
  noDataset: Sélectionnez un jeu de données GBFS.
  noLayers: "Aucun jeu lié « stations », « véhicules » ou « zones de circulation » n'a été trouvé : sélectionnez un jeu de données produit par le traitement GBFS."
  metadataUnavailable: Les jeux de données liés n'ont pas pu être chargés. Le jeu sélectionné est peut-être en cours de traitement, réessayez dans quelques minutes.
en:
  noConfig: This application has not been configured yet.
  noDataset: Select a GBFS dataset.
  noLayers: "No linked stations, vehicles or geofencing zones dataset was found: select a dataset produced by the GBFS processing."
  metadataUnavailable: The linked datasets could not be loaded. The selected dataset may still be processing, try again in a few minutes.
</i18n>

<style scoped>
.empty-wrap {
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
