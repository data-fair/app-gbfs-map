<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiMapLegend, mdiSelectionMarker } from '@mdi/js'
import { useDisplay } from 'vuetify'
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

const emit = defineEmits<{
  (e: 'toggle-layer', kind: LayerKind): void
  (e: 'refresh'): void
}>()

const { t } = useI18n()
const { height } = useDisplay()

const SELECTION_PANEL = 0
const LEGEND_PANEL = 1

const sheet = ref(false)
const tab = ref(LEGEND_PANEL)

function toggleSheet (target: number) {
  // le groupe est en lecture seule : sans cela il désélectionne l'onglet actif
  // avant ce handler, et l'onglet actif ne peut plus refermer la feuille
  const open = !(sheet.value && tab.value === target)
  tab.value = target
  sheet.value = open
}

// a selection opens the sheet on its details (restored from the URL on mount too);
// once cleared, back to the legend (the Selection tab then shows its hint)
watch(() => props.selection, (value) => {
  if (value) {
    tab.value = SELECTION_PANEL
    sheet.value = true
  } else if (tab.value === SELECTION_PANEL) {
    tab.value = LEGEND_PANEL
    sheet.value = false
  }
}, { immediate: true })
</script>

<template>
  <div class="navigation-bottom">
    <v-bottom-sheet
      v-model="sheet"
      :scrim="false"
      persistent
    >
      <v-sheet
        class="px-3"
        :style="`max-height:${height / 2}px;overflow-y:auto`"
      >
        <selection-details
          v-if="tab === SELECTION_PANEL"
          :selection="selection"
          :stations="stations"
          :vehicles="vehicles"
          :zones="zones"
        />
        <map-legend
          v-if="tab === LEGEND_PANEL"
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
        <div style="height:60px" />
      </v-sheet>
    </v-bottom-sheet>
    <v-bottom-navigation
      :model-value="tab"
      style="z-index:3000"
      :aria-label="t('navigation')"
      :color="sheet ? 'primary' : ''"
    >
      <v-btn
        :value="SELECTION_PANEL"
        style="min-width:120px"
        size="small"
        class="pa-0"
        @click="toggleSheet(SELECTION_PANEL)"
      >
        <span>{{ t('selection') }}</span><v-icon :icon="mdiSelectionMarker" />
      </v-btn>
      <v-btn
        :value="LEGEND_PANEL"
        style="min-width:120px"
        size="small"
        class="pa-0"
        @click="toggleSheet(LEGEND_PANEL)"
      >
        <span>{{ t('legend') }}</span><v-icon :icon="mdiMapLegend" />
      </v-btn>
    </v-bottom-navigation>
  </div>
</template>

<i18n lang="yaml">
fr:
  selection: Sélection
  legend: Légende
  navigation: Navigation principale
en:
  selection: Selection
  legend: Legend
  navigation: Main navigation
</i18n>
