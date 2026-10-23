import type { StationProperties, VehicleProperties, ZoneProperties } from './gbfs.js'

/**
 * Élément dont le détail est affiché dans la section « Sélection » du panneau.
 * La sélection porte un instantané utilisé en repli quand l'objet disparaît du jeu
 * (une station fermée, un véhicule loué), et un identifiant pour suivre la valeur
 * courante après un rafraîchissement.
 */
export type Selection =
  | { kind: 'station', stationId: string, station: StationProperties }
  | { kind: 'vehicle', vehicleId: string, vehicle: VehicleProperties }
  | { kind: 'zone', zoneId: string, zone: ZoneProperties }
