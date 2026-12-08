import { computed, ref, watch } from 'vue'
import { useConfig } from './config.js'
import { fetchJson } from './http.js'
import {
  classifyDataset,
  datasetDocUrl,
  familyFromConfig,
  fragmentsListUrl,
  type LinkedRef,
  type ResourceKind
} from './gbfs.js'

/**
 * Résout la famille de jeux de données du traitement GBFS : le traitement rattache les
 * jeux produits au jeu de métadonnées comme fragments (`partOf`). Quand le jeu de
 * métadonnées sélectionné change, ses fragments sont listés et les jeux cartographiables
 * (stations, véhicules, zones de circulation) sont classés par schéma.
 *
 * La famille complète est poussée dans le tableau racine configuration.datasets par
 * messages set-config, en mode draft : data-fair n'accorde le contournement de
 * permissions de la clé d'application qu'aux jeux listés dans datasets
 * (application-key.ts). Les jeux liés sont ensuite relus de ce tableau, classifiés par
 * schéma (familyFromConfig). Le résultat est aussi utilisé localement (dev, app publiée
 * avant configuration).
 */
export function useFamily () {
  const { config, notifyConfigChange, application } = useConfig()

  const metadataDataset = computed(() => (config.value as any)?.datasets?.[0])

  // valeur effective = entrées du tableau datasets classifiées, sinon détection locale
  // (immédiate après détection, avant l'écho set-config du mode draft)
  const localLinked = ref<Partial<Record<ResourceKind, LinkedRef>>>({})

  const linkedDataset = (kind: ResourceKind) => computed(() =>
    familyFromConfig((config.value as any)?.datasets)[kind] ?? localLinked.value[kind] ?? null)
  const stationsDataset = linkedDataset('stations')
  const vehiclesDataset = linkedDataset('vehicles')
  const zonesDataset = linkedDataset('geofencing-zones')

  // état de la détection, pour l'erreur affichée quand aucune couche n'est trouvée
  const resolved = ref(false)
  const error = ref<string | null>(null)

  let resolving = false

  // ordre stable des jeux liés dans configuration.datasets
  const LINKED_ORDER: ResourceKind[] = ['stations', 'vehicles', 'geofencing-zones']
  const datasetKey = (datasets: any[]) => datasets.map(d => `${d?.id ?? ''}|${d?.href ?? ''}`).join(',')

  async function resolve () {
    const dataset = metadataDataset.value
    const selectedId = dataset?.id as string | undefined
    if (!selectedId || resolving) return
    resolving = true
    error.value = null
    try {
      const fragments = await fetchJson<{ results: Array<{ id: string, title?: string, href?: string, schema?: Array<{ key?: string }> }> }>(
        fragmentsListUrl(application.apiUrl, selectedId))

      const found = new Map<ResourceKind, LinkedRef>()
      for (const doc of fragments.results ?? []) {
        const kind = classifyDataset(doc)
        if (!kind || found.has(kind)) continue
        found.set(kind, {
          id: doc.id,
          href: doc.href ?? datasetDocUrl(application.apiUrl, doc.id),
          title: doc.title ?? doc.id,
          schema: doc.schema
        })
      }

      localLinked.value = Object.fromEntries(found) as Partial<Record<ResourceKind, LinkedRef>>

      // La famille complète est référencée dans configuration.datasets : le jeu de
      // métadonnées (entrées réduites aux propriétés déclarées par le schéma, les
      // propriétés injectées au runtime déclencheraient la validation
      // additionalProperties:false du formulaire) puis les jeux liés, qui portent
      // leur schéma pour rester classifiables par familyFromConfig.
      const linkedEntries = LINKED_ORDER
        .map(kind => found.get(kind))
        .filter((entry): entry is LinkedRef => !!entry)
      if (linkedEntries.length) {
        const metadataRef: Record<string, unknown> = { id: dataset.id }
        for (const key of ['href', 'title', 'schema']) {
          if (dataset[key] !== undefined) metadataRef[key] = dataset[key]
        }
        const desired = [metadataRef, ...linkedEntries]
        const current = ((config.value as any)?.datasets ?? []) as any[]
        if (datasetKey(current) !== datasetKey(desired)) {
          notifyConfigChange('datasets', desired)
        }
      }

      resolved.value = true
    } catch {
      // le jeu est peut-être en cours de finalisation : erreur remontée seulement si
      // aucune couche n'est déjà disponible dans la configuration
      error.value = 'Impossible de charger les jeux de données liés. Le jeu sélectionné est peut-être en cours de finalisation.'
    } finally {
      resolving = false
    }
  }

  // une clé stable (id + href) évite de repartir sur le simple echo set-config du draft
  watch(() => `${metadataDataset.value?.id}|${metadataDataset.value?.href}`, resolve, { immediate: true })

  return { metadataDataset, stationsDataset, vehiclesDataset, zonesDataset, resolved, error }
}
