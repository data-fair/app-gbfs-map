<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FeatureCollection, Point } from 'geojson'
import StationDetails from './station-details.vue'
import VehicleDetails from './vehicle-details.vue'
import ZoneDetails from './zone-details.vue'
import type { StationProperties, VehicleProperties, ZoneProperties } from '@/composables/gbfs.js'
import type { Selection } from '@/composables/selection.js'

const { t } = useI18n()

const props = defineProps<{
  selection: Selection | null
  stations: FeatureCollection<Point, StationProperties> | null
  vehicles: FeatureCollection<Point, VehicleProperties> | null
  zones: FeatureCollection | null
}>()

// l'objet est relu dans les jeux courants : disponibilité et fraîcheur suivent le
// rafraîchissement, l'instantané de sélection sert de repli quand il a disparu
const station = computed(() => {
  const selected = props.selection
  if (selected?.kind !== 'station') return null
  const live = props.stations?.features.find(f => f.properties.station_id === selected.stationId)
  return live?.properties ?? selected.station
})

const vehicle = computed(() => {
  const selected = props.selection
  if (selected?.kind !== 'vehicle') return null
  const live = props.vehicles?.features.find(f => f.properties.vehicle_id === selected.vehicleId)
  return live?.properties ?? selected.vehicle
})

const zone = computed(() => {
  const selected = props.selection
  if (selected?.kind !== 'zone') return null
  const live = props.zones?.features.find(f => (f.properties as any)?._id === selected.zoneId)
  return (live?.properties as ZoneProperties | undefined) ?? selected.zone
})
</script>

<template>
  <station-details
    v-if="station"
    :key="station.station_id"
    :station="station"
  />
  <vehicle-details
    v-else-if="vehicle"
    :key="vehicle.vehicle_id"
    :vehicle="vehicle"
  />
  <zone-details
    v-else-if="zone"
    :key="zone.name"
    :zone="zone"
  />
  <p
    v-else
    class="text-body-medium text-medium-emphasis"
  >
    {{ t('hint') }}
  </p>
</template>

<i18n lang="yaml">
fr:
  hint: Cliquez sur une station, un véhicule ou une zone de la carte pour afficher son détail.
en:
  hint: Click a station, a vehicle or a zone on the map to show its details.
</i18n>
