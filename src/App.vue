<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import type { FeatureCollection, Point } from 'geojson'
import { mdiBike } from '@mdi/js'
import DfUiNotif from '@data-fair/lib-vuetify/ui-notif.vue'
import { useUiNotif } from '@data-fair/lib-vue/ui-notif.js'
import { isDraftMode, useConfig } from './composables/config'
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

type LayerStatus = 'idle' | 'loading' | 'done' | 'error'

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
    status.value = 'error'
    sendUiNotif({ type: 'error', msg: `Échec du chargement de la couche « ${dataset.title} »`, error: err })
  }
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
  (stationsStatus.value === 'done' || stationsStatus.value === 'error') &&
  (vehiclesStatus.value === 'done' || vehiclesStatus.value === 'error') &&
  (zonesStatus.value === 'done' || zonesStatus.value === 'error') &&
  // tant que la famille n'est pas résolue, un `href` encore absent n'est pas un état final
  (family.resolved.value || !!family.error.value ||
    !!family.stationsDataset.value?.href || !!family.vehiclesDataset.value?.href || !!family.zonesDataset.value?.href))

watch(layersSettled, (settled) => {
  if (!settled) return
  lastLoadedAt = Date.now()
  if (refreshing.value) refreshing.value = false
}, { immediate: true })

function refresh () {
  if (refreshing.value) return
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

const familyError = computed(() => {
  const hasLayers = stationCount.value > 0 || vehicleCount.value > 0 || zoneCount.value > 0 ||
    !!family.stationsDataset.value || !!family.vehiclesDataset.value || !!family.zonesDataset.value
  // l'erreur de résolution n'est affichée que si la configuration n'a pas déjà des couches
  if (family.error.value && !hasLayers) return family.error.value
  if (!family.resolved.value) return null
  if (!hasLayers) {
    return 'Aucun jeu lié « stations », « véhicules » ou « zones de circulation » n\'a été trouvé : sélectionnez un jeu de données produit par le traitement GBFS.'
  }
  return null
})

const title = computed(() => family.metadataDataset.value?.title || 'Libre-service')

const displayError = computed(() => error.value ?? familyError.value ?? undefined)

let captureCalled = false
watch([mapReady, layersSettled, displayError], () => {
  if (captureCalled) return
  // configuration inexploitable : capturer quand même pour ne pas attendre le timeout du service
  if (displayError.value) {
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

// rapport d'erreur de configuration : uniquement en mode draft, sinon un POST réussi
// ferait passer l'application en erreur (cf. contrat POST {application.href}/error)
watch(error, (message) => {
  if (message && isDraftMode() && window.parent !== window) {
    fetch(window.APPLICATION.href + '/error', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message })
    }).catch(() => {})
  }
}, { immediate: true })
</script>

<template>
  <v-app>
    <v-main>
      <template v-if="error || familyError">
        <div class="empty-wrap">
          <v-empty-state
            :title="displayError"
            headline="Configuration incomplète"
            :icon="mdiBike"
          />
        </div>
      </template>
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
    <DfUiNotif />
  </v-app>
</template>

<style scoped>
.empty-wrap {
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
