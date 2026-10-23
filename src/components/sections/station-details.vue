<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import dayjs from 'dayjs'
import { stationStatus, type StationProperties } from '@/composables/gbfs.js'

const { t } = useI18n()

const props = defineProps<{
  station: StationProperties
}>()

const name = computed(() => props.station.name || props.station.short_name || props.station.station_id || t('station'))
const address = computed(() => [props.station.address, props.station.post_code].filter(Boolean).join(', '))
const status = computed(() => stationStatus(props.station))
const lastReported = computed(() => props.station.last_reported
  ? dayjs(props.station.last_reported).format('DD/MM/YYYY à HH:mm')
  : null)

const available = computed(() => props.station.num_vehicles_available)
const docks = computed(() => props.station.num_docks_available)
</script>

<template>
  <div class="gbfs-details">
    <div class="font-weight-bold mb-1">
      {{ name }}
    </div>
    <div
      v-if="address"
      class="text-body-medium text-medium-emphasis mb-1"
    >
      {{ address }}
    </div>
    <v-chip
      :color="status === 'available' ? 'success' : status === 'low' ? 'warning' : status === 'empty' ? 'error' : 'default'"
      size="small"
      class="mb-2"
      variant="tonal"
    >
      {{ t(`status.${status}`) }}
    </v-chip>

    <div class="detail-row">
      <span>{{ t('available') }}</span>
      <strong>{{ available ?? t('unknown') }}</strong>
    </div>
    <div
      v-if="docks != null"
      class="detail-row"
    >
      <span>{{ t('docks') }}</span>
      <strong>{{ docks }}</strong>
    </div>
    <div
      v-if="station.capacity != null"
      class="detail-row"
    >
      <span>{{ t('capacity') }}</span>
      <strong>{{ station.capacity }}</strong>
    </div>
    <div
      v-if="station.num_vehicles_disabled"
      class="detail-row"
    >
      <span>{{ t('disabled') }}</span>
      <strong>{{ station.num_vehicles_disabled }}</strong>
    </div>
    <div
      v-if="station.num_docks_disabled"
      class="detail-row"
    >
      <span>{{ t('docksDisabled') }}</span>
      <strong>{{ station.num_docks_disabled }}</strong>
    </div>
    <div
      v-if="station.vehicle_types_available"
      class="detail-row"
    >
      <span>{{ t('byType') }}</span>
      <strong class="text-right">{{ station.vehicle_types_available }}</strong>
    </div>

    <div class="mt-2 text-body-small text-medium-emphasis">
      <div v-if="station.is_renting === false">
        {{ t('notRenting') }}
      </div>
      <div v-else-if="station.is_returning === false">
        {{ t('notReturning') }}
      </div>
      <div v-if="lastReported">
        {{ t('reported', { date: lastReported }) }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.detail-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 0.875rem;
  padding: 2px 0;
}
</style>

<i18n lang="yaml">
fr:
  station: Station
  status:
    available: Disponible
    low: Peu de véhicules
    empty: Vide
    offline: Hors service
    unknown: Inconnue
  available: Véhicules disponibles
  docks: Bornes libres
  capacity: Capacité
  disabled: Véhicules indisponibles
  docksDisabled: Bornes hors service
  byType: Véhicules par type
  notRenting: Location impossible pour le moment.
  notReturning: Restitution impossible pour le moment.
  reported: "Dernier relevé : {date}"
  unknown: Non renseigné
en:
  station: Station
  status:
    available: Available
    low: Few vehicles
    empty: Empty
    offline: Out of service
    unknown: Unknown
  available: Vehicles available
  docks: Free docks
  capacity: Capacity
  disabled: Disabled vehicles
  docksDisabled: Disabled docks
  byType: Vehicles by type
  notRenting: Renting currently unavailable.
  notReturning: Returning currently unavailable.
  reported: "Last reported: {date}"
  unknown: Unknown
</i18n>
