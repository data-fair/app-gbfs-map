<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import dayjs from 'dayjs'
import { formatDistance, formatPercent, formFactorColor, formFactorLabel, type VehicleProperties } from '@/composables/gbfs.js'

const { t } = useI18n()

const props = defineProps<{
  vehicle: VehicleProperties
}>()

const label = computed(() => props.vehicle.vehicle_type_name || props.vehicle.model || props.vehicle.vehicle_id || t('vehicle'))
const color = computed(() => formFactorColor(props.vehicle.form_factor))
const range = computed(() => formatDistance(props.vehicle.current_range_meters))
const fuel = computed(() => formatPercent(props.vehicle.current_fuel_percent))
const lastReported = computed(() => props.vehicle.last_reported
  ? dayjs(props.vehicle.last_reported).format('DD/MM/YYYY à HH:mm')
  : null)
</script>

<template>
  <div class="gbfs-details">
    <div class="d-flex align-center ga-2 mb-1">
      <span
        class="vehicle-dot"
        :style="`background:${color}`"
      />
      <strong>{{ label }}</strong>
    </div>
    <div class="text-body-medium text-medium-emphasis mb-1">
      {{ formFactorLabel(vehicle.form_factor) }}
      <template v-if="vehicle.vehicle_id">
        · {{ vehicle.vehicle_id }}
      </template>
    </div>

    <v-chip
      v-if="vehicle.is_reserved"
      size="small"
      variant="tonal"
      class="mb-1 mr-1"
    >
      {{ t('reserved') }}
    </v-chip>
    <v-chip
      v-if="vehicle.is_disabled"
      size="small"
      color="warning"
      variant="tonal"
      class="mb-1"
    >
      {{ t('disabled') }}
    </v-chip>

    <div
      v-if="vehicle.make || vehicle.model"
      class="detail-row"
    >
      <span>{{ t('model') }}</span>
      <strong>{{ [vehicle.make, vehicle.model].filter(Boolean).join(' ') }}</strong>
    </div>
    <div
      v-if="range"
      class="detail-row"
    >
      <span>{{ t('range') }}</span>
      <strong>{{ range }}</strong>
    </div>
    <div
      v-if="fuel"
      class="detail-row"
    >
      <span>{{ t('fuel') }}</span>
      <strong>{{ fuel }}</strong>
    </div>
    <div
      v-if="vehicle.pricing_plan_name"
      class="detail-row"
    >
      <span>{{ t('pricing') }}</span>
      <strong class="text-right">{{ vehicle.pricing_plan_name }}</strong>
    </div>

    <div
      v-if="lastReported"
      class="mt-2 text-body-small text-medium-emphasis"
    >
      {{ t('reported', { date: lastReported }) }}
    </div>
  </div>
</template>

<style scoped>
.vehicle-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  flex: none;
}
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
  vehicle: Véhicule
  reserved: Réservé
  disabled: Indisponible
  model: Modèle
  range: Autonomie restante
  fuel: Niveau de charge
  pricing: Tarif
  reported: "Dernier relevé : {date}"
en:
  vehicle: Vehicle
  reserved: Reserved
  disabled: Disabled
  model: Model
  range: Remaining range
  fuel: Charge level
  pricing: Pricing plan
  reported: "Last reported: {date}"
</i18n>
