<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiMapLegend, mdiSelectionMarker } from '@mdi/js'
import type { FeatureCollection, Point } from 'geojson'
import SelectionDetails from './sections/selection-details.vue'
import MapLegend from './sections/map-legend.vue'
import type { Selection } from '@/composables/selection.js'
import type { LayerKind, LegendEntry, StationProperties, VehicleProperties } from '@/composables/gbfs.js'

const props = defineProps<{
  title: string
  lastUpdated: string | null
  stationCount: number
  vehicleCount: number
  zoneCount: number
  showStations: boolean
  showVehicles: boolean
  showZones: boolean
  stationLegend: LegendEntry[]
  vehicleLegend: LegendEntry[]
  refreshing: boolean
  selection: Selection | null
  stations: FeatureCollection<Point, StationProperties> | null
  vehicles: FeatureCollection<Point, VehicleProperties> | null
  zones: FeatureCollection | null
}>()

const { t } = useI18n()

const emit = defineEmits<{
  (e: 'toggle-layer', kind: LayerKind): void
  (e: 'refresh'): void
}>()

const SELECTION_PANEL = 0
const LEGEND_PANEL = 1

const panels = ref<number[]>([LEGEND_PANEL])

// la section Sélection s'ouvre à la sélection (y compris restaurée de l'URL au
// montage) et se referme quand elle est vidée
watch(() => props.selection, (value) => {
  if (value) {
    if (!panels.value.includes(SELECTION_PANEL)) panels.value.push(SELECTION_PANEL)
  } else {
    panels.value = panels.value.filter(v => v !== SELECTION_PANEL)
  }
}, { immediate: true })
</script>

<template>
  <v-expansion-panels
    v-model="panels"
    class="navigation-side"
    multiple
    variant="accordion"
    static
    flat
  >
    <v-expansion-panel>
      <v-expansion-panel-title
        :title="t(panels.includes(SELECTION_PANEL) ? 'collapse' : 'expand', { section: t('selection') })"
        class="px-3"
      >
        <v-icon
          :icon="mdiSelectionMarker"
          start
        />
        {{ t('selection') }}
      </v-expansion-panel-title>
      <v-expansion-panel-text>
        <selection-details
          :selection="selection"
          :stations="stations"
          :vehicles="vehicles"
          :zones="zones"
        />
      </v-expansion-panel-text>
    </v-expansion-panel>
    <v-expansion-panel>
      <v-divider />
      <v-expansion-panel-title
        :title="t(panels.includes(LEGEND_PANEL) ? 'collapse' : 'expand', { section: t('legend') })"
        class="px-3"
      >
        <v-icon
          :icon="mdiMapLegend"
          start
        />
        {{ t('legend') }}
      </v-expansion-panel-title>
      <v-expansion-panel-text>
        <map-legend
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
          @toggle-layer="emit('toggle-layer', $event)"
          @refresh="emit('refresh')"
        />
      </v-expansion-panel-text>
    </v-expansion-panel>
  </v-expansion-panels>
</template>

<style scoped>
/* no padding prop on v-expansion-panel-text: the same 12 px gutter as the section titles (px-3) */
.navigation-side :deep(.v-expansion-panel-text__wrapper) {
  padding-inline: 12px;
}
</style>

<i18n lang="yaml">
fr:
  selection: Sélection
  legend: Légende
  collapse: Replier « {section} »
  expand: Déplier « {section} »
en:
  selection: Selection
  legend: Legend
  collapse: Collapse "{section}"
  expand: Expand "{section}"
</i18n>
