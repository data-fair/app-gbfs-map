<script setup lang="ts">
import { computed } from 'vue'
import { useDisplay } from 'vuetify'
import type { FeatureCollection, Point } from 'geojson'
import GbfsMap from './gbfs-map.vue'
import NavigationSide from './navigation-side.vue'
import NavigationBottom from './navigation-bottom.vue'
import type { LayerKind, LegendEntry, StationProperties, VehicleProperties } from '@/composables/gbfs.js'
import type { Selection } from '@/composables/selection.js'

const props = defineProps<{
  stations: FeatureCollection<Point, StationProperties> | null
  vehicles: FeatureCollection<Point, VehicleProperties> | null
  zones: FeatureCollection | null
  styleUrl: string
  fitKey: string | null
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
  panelPosition: 'left' | 'right'
  largePanel: boolean
}>()

const emit = defineEmits<{
  (e: 'ready'): void
  (e: 'select', selection: Selection): void
  (e: 'clear'): void
  (e: 'toggle-layer', kind: LayerKind): void
  (e: 'refresh'): void
}>()

const { width, height } = useDisplay()

const isMobile = computed(() => width.value < (props.largePanel ? 800 : 600))
const panelCols = computed(() => props.largePanel ? 6 : 4)
const panelColsLg = computed(() => props.largePanel ? 5 : 3)
const panelColsXl = computed(() => props.largePanel ? 4 : 2)
const mapCols = computed(() => 12 - panelCols.value)
const mapColsLg = computed(() => 12 - panelColsLg.value)
const mapColsXl = computed(() => 12 - panelColsXl.value)
</script>

<template>
  <template v-if="isMobile">
    <div
      class="map-host"
      :style="`height:${height - 56}px`"
    >
      <gbfs-map
        :stations="stations"
        :vehicles="vehicles"
        :zones="zones"
        :style-url="styleUrl"
        :fit-key="fitKey"
        :show-stations="showStations"
        :show-vehicles="showVehicles"
        :show-zones="showZones"
        @ready="emit('ready')"
        @select="emit('select', $event)"
        @clear="emit('clear')"
      />
    </div>
    <navigation-bottom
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
      :stations="stations"
      :vehicles="vehicles"
      :zones="zones"
      @toggle-layer="emit('toggle-layer', $event)"
      @refresh="emit('refresh')"
    />
  </template>
  <v-row
    v-else
    class="ma-0 ga-0"
    :style="`height:${height}px`"
  >
    <v-col
      v-if="panelPosition === 'left'"
      class="pa-0"
      :cols="panelCols"
      :lg="panelColsLg"
      :xl="panelColsXl"
      :style="`height:${height}px;overflow-y:auto`"
    >
      <navigation-side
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
        :stations="stations"
        :vehicles="vehicles"
        :zones="zones"
        @toggle-layer="emit('toggle-layer', $event)"
        @refresh="emit('refresh')"
      />
    </v-col>
    <v-col
      class="pa-0"
      :cols="mapCols"
      :lg="mapColsLg"
      :xl="mapColsXl"
      :style="`height:${height}px`"
    >
      <div
        class="map-host"
        style="height:100%"
      >
        <gbfs-map
          :stations="stations"
          :vehicles="vehicles"
          :zones="zones"
          :style-url="styleUrl"
          :fit-key="fitKey"
          :show-stations="showStations"
          :show-vehicles="showVehicles"
          :show-zones="showZones"
          @ready="emit('ready')"
          @select="emit('select', $event)"
          @clear="emit('clear')"
        />
      </div>
    </v-col>
    <v-col
      v-if="panelPosition !== 'left'"
      class="pa-0"
      :cols="panelCols"
      :lg="panelColsLg"
      :xl="panelColsXl"
      :style="`height:${height}px;overflow-y:auto`"
    >
      <navigation-side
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
        :stations="stations"
        :vehicles="vehicles"
        :zones="zones"
        @toggle-layer="emit('toggle-layer', $event)"
        @refresh="emit('refresh')"
      />
    </v-col>
  </v-row>
</template>

<style scoped>
.map-host {
  position: relative;
}
</style>
