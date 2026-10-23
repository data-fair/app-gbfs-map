<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import dayjs from 'dayjs'
import type { ZoneProperties } from '@/composables/gbfs.js'

const { t } = useI18n()

const props = defineProps<{
  zone: ZoneProperties
}>()

const name = computed(() => props.zone.name || t('zone'))
const validFrom = computed(() => props.zone.start ? dayjs(props.zone.start).format('DD/MM/YYYY à HH:mm') : null)
const validUntil = computed(() => props.zone.end ? dayjs(props.zone.end).format('DD/MM/YYYY à HH:mm') : null)

const yesNo = (value: boolean | undefined) => value === undefined ? null : value ? t('yes') : t('no')
const rules = computed(() => [
  { key: 'start', label: t('rideStart'), value: yesNo(props.zone.ride_start_allowed) },
  { key: 'end', label: t('rideEnd'), value: yesNo(props.zone.ride_end_allowed) },
  { key: 'through', label: t('rideThrough'), value: yesNo(props.zone.ride_through_allowed) },
  { key: 'speed', label: t('maximumSpeed'), value: props.zone.maximum_speed_kph != null ? `${props.zone.maximum_speed_kph} km/h` : null },
  { key: 'parking', label: t('stationParking'), value: yesNo(props.zone.station_parking) }
].filter(rule => rule.value))
</script>

<template>
  <div class="gbfs-details">
    <div class="font-weight-bold mb-1">
      {{ name }}
    </div>
    <div
      v-for="rule in rules"
      :key="rule.key"
      class="detail-row"
    >
      <span>{{ rule.label }}</span>
      <strong>{{ rule.value }}</strong>
    </div>
    <div
      v-if="validFrom || validUntil"
      class="mt-2 text-body-small text-medium-emphasis"
    >
      <div v-if="validFrom">
        {{ t('validFrom', { date: validFrom }) }}
      </div>
      <div v-if="validUntil">
        {{ t('validUntil', { date: validUntil }) }}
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
  zone: Zone de circulation
  rideStart: Départ autorisé
  rideEnd: Arrivée autorisée
  rideThrough: Traversée autorisée
  maximumSpeed: Vitesse maximale
  stationParking: Stationnement en station obligatoire
  validFrom: "Valide à partir du {date}"
  validUntil: "Valide jusqu'au {date}"
  yes: Oui
  no: Non
en:
  zone: Geofencing zone
  rideStart: Ride start allowed
  rideEnd: Ride end allowed
  rideThrough: Ride through allowed
  maximumSpeed: Maximum speed
  stationParking: Station parking required
  validFrom: "Valid from {date}"
  validUntil: "Valid until {date}"
  yes: Yes
  no: No
</i18n>
