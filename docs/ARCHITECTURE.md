# Architecture

## Choix : extension de navigateur (Manifest V3)

C'est la seule option qui respecte les trois contraintes à la fois :
1. Le plan de salle (`s.pathe.fr/api/seatmap`) n'est **lisible que depuis un navigateur** sur `s.pathe.fr` : Akamai bloque les serveurs, et le CORS bloque les autres origines.
2. **Pas de contournement** d'Akamai.
3. CGU Pathé : usage **personnel et privé** autorisé, **site tiers interdit**.

## Stack

WXT (Chrome et Firefox, MV3) · TypeScript strict · Preact · CSS simple en Shadow DOM · Zod · Vitest · Playwright.

## Où s'exécute quoi

```
www.pathe.fr/films/…                     tout onglet
  └─ www-pathe.content.ts                  └─ icône ou Alt+Maj+P
       bouton « Voir les places »               │
              │  message « open »               │
              └───────────────┬─────────────────┘
                              ▼
                       background.ts
          cherche une séance du film sur www.pathe.fr/api,
          puis ouvre sa page de réservation avec #pathe-seances?film=…
                              ▼
            s.pathe.fr/fr/V3335S…/booking      ← page officielle, intacte dessous
              └─ s-pathe.content/index.tsx     ← écran plein page, en Shadow DOM
                   ├─ www.pathe.fr/api/…       (CORS ouvert)
                   └─ s.pathe.fr/api/…         (même origine)
```

- L'écran a besoin d'une page `s.pathe.fr`, quelle qu'elle soit. La séance de cette page n'a pas d'importance : on peut ensuite tout parcourir sans recharger.
- Le film demandé voyage dans le **fragment** de l'adresse, qui n'est jamais envoyé à Pathé. Le content script le lit au tout début du chargement, puis le retire.
- Les appels à `s.pathe.fr` attendent que la page officielle ait fini de se charger.
- « Réserver » ferme l'écran si la page est déjà la bonne, sinon va sur la page officielle de la séance.
- Sur une page `s.pathe.fr`, l'icône ouvre et ferme l'écran sur place.

## Découpage

```
src/
  entrypoints/
    background.ts              icône, raccourci, ouverture de la bonne page
    s-pathe.content/           l'écran, sur s.pathe.fr
    www-pathe.content.ts       le bouton, sur www.pathe.fr
    erreur/                    page affichée si aucune séance ne peut être ouverte
  lib/
    http.ts                    seul passage vers Pathé : file, arrêt sur 403/429, Zod
    queue.ts                   une requête à la fois, 500 ms au moins entre deux
    cache.ts  store.ts         cache avec durée de vie ; mémoire ou stockage de l'extension
    clock.ts                   heure de Paris, libellés de jours
    opening.ts                 quelle page ouvrir, et avec quel film
    prefs.ts  errors.ts  messages.ts
    pathe/
      schemas.ts               forme attendue des réponses       ← à corriger si Pathé change
      normalize.ts             réponses → types du domaine
      www.ts  seatmap.ts       clients des deux domaines
      types.ts  ids.ts  tags.ts
  ui/
    App.tsx                    l'écran : état et disposition
    hooks.ts                   chargements, jauges, plan et son rafraîchissement
    Combobox.tsx  ShowtimeList.tsx  SeatPanel.tsx  SeatMap.tsx  ErrorNotice.tsx
```

## Calcul des places libres

`libres = seatsTotalCount − occupés`, où `occupés` est le plus grand des deux nombres suivants : `seatsOccupied` (`/seating`), et le nombre de sièges marqués pris par `/map` **ou** `/seating`. Un statut de siège inconnu compte comme pris. `seatsAvailable` n'est jamais utilisé, car il ne descend pas avec les ventes.

Avant d'ouvrir le plan, la jauge de la liste utilise `auditoriumCapacity − seatsOccupied`.

## Flux et budget d'appels

| Action | Appels | Cache |
|---|---|---|
| Ouvrir depuis l'icône ou le bouton | `shows` du cinéma, puis 1 à 4 × `showtimes` | voir ci-dessous |
| Ouvrir l'écran | `shows` du cinéma, titres | 1 h, 24 h |
| Ouvrir le sélecteur de cinéma | `cinemas` (380 Ko, donc jamais avant) | 24 h |
| Choisir film et jour | 1 × `showtimes` | 10 min, en mémoire |
| Jauges de la liste | 1 × `seating` par séance à venir affichée, une après l'autre | 2 min, en mémoire |
| S'arrêter sur une séance (200 ms) | 1 × `map`, et `seating` s'il n'est plus en cache | 2 min, en mémoire |
| Rafraîchissement du plan affiché, toutes les 2 min | `map` + `seating` | — |
| Jeton | 1 × `token`, renouvelé une fois après un 401 | 2 h, en mémoire |

- **On ne charge jamais les jauges de tous les films.**
- Pas de rafraîchissement quand l'onglet est caché, ni après une erreur.
- Au premier **403 ou 429**, tout s'arrête pendant 5 min, dans tous les onglets, même après un rechargement. Ensuite, c'est à l'utilisateur de cliquer sur « Réessayer ».

La file d'appels est propre à chaque onglet ; la pause et le catalogue sont partagés.

## Permissions

`storage` (préférences, catalogue, pause), et l'accès à `www.pathe.fr` et `s.pathe.fr`. Rien d'autre.
