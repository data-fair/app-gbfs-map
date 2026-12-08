# app-gbfs-map

Application de cartographie pour [data-fair](https://github.com/data-fair/data-fair) : service de mobilité en libre-service au format GBFS (vélos, trottinettes, voitures).

## Fonctionnement

L'application s'appuie sur le traitement [processing-gbfs](https://github.com/data-fair/processing-gbfs), qui produit un jeu de métadonnées sans données et jusqu'à cinq jeux liés :

- **métadonnées** : jeu sans données, porteur des fichiers JSON du service en pièces jointes ;
- **stations** : un point par station, avec sa disponibilité courante ;
- **véhicules** : un point par véhicule en libre-service disponible ;
- **zones de circulation** : les polygones de geofencing et leurs règles ;
- **types de véhicules** et **tarifs** : catalogues, non cartographiés ici.

La configuration ne demande que la sélection du jeu de métadonnées : les jeux liés sont détectés automatiquement comme fragments de ce jeu (`partOf`, classification par schéma) et injectés dans la configuration dans des champs cachés. Les jeux sont des jeux REST entièrement remplacés à chaque exécution du traitement : l'application les relit, elle ne contacte jamais directement le service GBFS (pas de contrainte de CORS).

## Couches de la carte

- stations, colorées par disponibilité : vert (véhicules disponibles), orange (moins de 3), rouge (aucun), gris (hors service), bleu-gris (disponibilité inconnue) ;
- véhicules libres, colorés par catégorie (vélo, trottinette, voiture…) ;
- zones de circulation, en aplat violet pointillé.

Chaque couche peut être masquée depuis la légende. Clic sur une station, un véhicule ou une zone pour afficher son détail (disponibilité, capacité, modèle, autonomie, tarif, règles de circulation).

Les jeux sont rafraîchis toutes les 5 minutes quand l'onglet est visible, et à son retour au premier plan ; la légende affiche la date de production du flux GBFS et un bouton de rafraîchissement manuel.

## Développement

```bash
npm install
npm run dev        # vite + df-dev-server dans zellij
npm test           # tests playwright (unit + e2e)
npm run quality    # lint + types + build + tests + audit
```
