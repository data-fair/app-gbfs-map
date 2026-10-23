<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiClockOutline, mdiRefresh } from '@mdi/js'
import dayjs from 'dayjs'
import type { LayerKind, LegendEntry } from '@/composables/gbfs.js'

const { t } = useI18n()

const props = defineProps<{
  title: string
  /** date de production du flux GBFS, commune aux jeux (`updated_at`) */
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
}>()

const emit = defineEmits<{
  (e: 'toggle-layer', kind: LayerKind): void
  (e: 'refresh'): void
}>()

const lastUpdatedLabel = computed(() => props.lastUpdated ? dayjs(props.lastUpdated).format('DD/MM/YYYY à HH:mm') : null)
</script>

<template>
  <div class="map-legend">
    <div class="text-title-small mb-1">
      {{ title }}
    </div>
    <div class="d-flex align-center ga-2 pb-2 text-body-small text-medium-emphasis">
      <template v-if="lastUpdatedLabel">
        <v-icon
          :icon="mdiClockOutline"
          size="x-small"
        />
        <span>{{ t('updated', { date: lastUpdatedLabel }) }}</span>
      </template>
      <template v-else>
        <span>{{ t('noDate') }}</span>
      </template>
      <v-spacer />
      <v-btn
        :icon="mdiRefresh"
        :loading="refreshing"
        :aria-label="t('refresh')"
        :title="t('refresh')"
        size="x-small"
        variant="text"
        @click="emit('refresh')"
      />
    </div>
    <v-divider class="mb-1" />

    <div class="text-label-small text-uppercase text-medium-emphasis">
      {{ t('layers') }}
    </div>
    <v-switch
      :model-value="showStations"
      :label="t('stationsCount', stationCount)"
      :disabled="stationCount === 0"
      color="primary"
      density="compact"
      hide-details
      @update:model-value="emit('toggle-layer', 'stations')"
    />
    <v-switch
      :model-value="showVehicles"
      :label="t('vehiclesCount', vehicleCount)"
      :disabled="vehicleCount === 0"
      color="primary"
      density="compact"
      hide-details
      @update:model-value="emit('toggle-layer', 'vehicles')"
    />
    <v-switch
      v-if="zoneCount > 0"
      :model-value="showZones"
      :label="t('zonesCount', zoneCount)"
      color="primary"
      density="compact"
      hide-details
      @update:model-value="emit('toggle-layer', 'zones')"
    />

    <template v-if="showStations && stationLegend.length">
      <v-divider class="my-2" />
      <div class="text-label-small text-uppercase text-medium-emphasis mb-1">
        {{ t('stationAvailability') }}
      </div>
      <div
        v-for="entry in stationLegend"
        :key="entry.key"
        class="d-flex align-center ga-2 text-body-medium"
      >
        <span
          class="legend-dot"
          :style="`background:${entry.color}`"
        />
        <span class="flex-grow-1">{{ entry.label }}</span>
        <span class="text-medium-emphasis">{{ entry.count }}</span>
      </div>
    </template>

    <template v-if="showVehicles && vehicleLegend.length">
      <v-divider class="my-2" />
      <div class="text-label-small text-uppercase text-medium-emphasis mb-1">
        {{ t('vehicleTypes') }}
      </div>
      <div
        v-for="entry in vehicleLegend"
        :key="entry.key"
        class="d-flex align-center ga-2 text-body-medium"
      >
        <span
          class="legend-dot legend-dot--small"
          :style="`background:${entry.color}`"
        />
        <span class="flex-grow-1">{{ entry.label }}</span>
        <span class="text-medium-emphasis">{{ entry.count }}</span>
      </div>
    </template>

    <template v-if="showZones && zoneCount > 0">
      <v-divider class="my-2" />
      <div class="d-flex align-center ga-2 text-body-medium">
        <span class="legend-zone" />
        <span>{{ t('zones') }}</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.legend-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  flex: none;
}
.legend-dot--small {
  width: 9px;
  height: 9px;
}
.legend-zone {
  width: 14px;
  height: 10px;
  flex: none;
  border: 1px dashed #7e57c2;
  background: rgb(126 87 194 / 8%);
}
</style>

<i18n lang="yaml">
fr:
  updated: "Données du {date}"
  noDate: Date de production inconnue
  refresh: Rafraîchir les données
  layers: Couches
  stationsCount: "Stations ({n})"
  vehiclesCount: "Véhicules ({n})"
  zonesCount: "Zones de circulation ({n})"
  stationAvailability: Disponibilité des stations
  vehicleTypes: Catégories de véhicules
  zones: Zones de circulation
en:
  updated: "Data from {date}"
  noDate: Production date unknown
  refresh: Refresh data
  layers: Layers
  stationsCount: "Stations ({n})"
  vehiclesCount: "Vehicles ({n})"
  zonesCount: "Geofencing zones ({n})"
  stationAvailability: Station availability
  vehicleTypes: Vehicle categories
  zones: Geofencing zones
</i18n>
