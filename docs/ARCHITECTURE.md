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
  └─ bouton « Voir les places »            └─ icône ou Alt+Maj+P
              │  message « open »               │
              └───────────────┬─────────────────┘
                              ▼
                       background.ts
          ouvre une page de réservation, avec #pathe-seances?film=…
                              ▼
            s.pathe.fr/fr/V3335S…/booking      ← page officielle, intacte dessous
              └─ screen/screen.tsx             ← écran plein page, en Shadow DOM
                   ├─ www.pathe.fr/api/…       (CORS ouvert)
                   └─ s.pathe.fr/api/…         (même origine)
```

- L'écran a besoin d'une page `s.pathe.fr`, quelle qu'elle soit : on peut ensuite tout parcourir sans recharger. L'extension retient une page dont les ventes sont encore ouvertes, et s'ouvre donc **sans rien demander à Pathé**.
- Le film demandé voyage dans le **fragment** de l'adresse, qui n'est jamais envoyé à Pathé. Il est lu au tout début du chargement, puis retiré.
- L'écran s'affiche avant la page officielle. Seuls les appels à `s.pathe.fr` attendent qu'elle soit lue.
- « Réserver » ferme l'écran si la page est déjà la bonne, sinon va sur la page officielle de la séance.
- Le **script utilisateur** (iPhone) réunit les deux moitiés dans un seul fichier. Il remplace le stockage de l'extension par celui du gestionnaire de scripts, et ouvre l'écran dans le même onglet.

## Découpage

```
src/
  entrypoints/                 l'extension : icône, onglets, messages
    background.ts  s-pathe.content.ts  www-pathe.content.ts  erreur/
  screen/                      commun à l'extension et au script
    screen.tsx                 pose et retire l'écran
    film-button.ts             bouton « Voir les places »
  lib/
    http.ts  queue.ts          seul passage vers Pathé : file, arrêt sur 403/429, Zod
    cache.ts  store.ts         cache avec durée de vie, sur le stockage du navigateur
    opening.ts                 quelle page ouvrir, et avec quel film
    clock.ts  prefs.ts  errors.ts  messages.ts
    pathe/
      schemas.ts               forme attendue des réponses       ← à corriger si Pathé change
      normalize.ts             réponses → types du domaine
      adjacent.ts              places côte à côte, et les meilleures d'entre elles
      www.ts  seatmap.ts       clients des deux domaines
      types.ts  ids.ts  tags.ts
  ui/
    App.tsx                    l'écran : état et disposition
    hooks.ts                   chargements, plans, taille d'écran, bouton Retour
    verdict.ts                 « cette séance convient-elle ? », et comment le dire
    DayTabs  TogetherPicker  Combobox  ShowtimeList  SeatPanel  SeatMap  ErrorNotice
userscript/                    entrée et construction du script pour iPhone
tests/                         voir TESTS.md
```

## Places libres et places conseillées

`libres = capacité − occupés`, où `occupés` est le plus grand de deux nombres : `seatsOccupied` (`/seating`), et le nombre de sièges marqués pris par `/map` **ou** `/seating`. Un statut inconnu compte comme pris. `seatsAvailable` n'est jamais utilisé, car il ne descend pas avec les ventes.

- **Côte à côte** : des sièges libres qui se suivent dans une rangée. Une allée coupe la suite. Les places PMR et accompagnateur ne sont jamais proposées, ni deux moitiés de canapés différents.
- **Conseillées** : les plus proches du centre, aux deux tiers de la salle. C'est une habitude de spectateur, pas une norme.
- **La liste** pose les places vendues sur la forme de la salle, déjà connue. **La séance ouverte** relit les deux sources, et corrige la liste si besoin.

## Budget d'appels

| Action | Appels | Cache |
|---|---|---|
| Ouvrir l'écran | `shows` du cinéma, titres | 1 h, 24 h |
| Ouvrir le sélecteur de cinéma | `cinemas` (380 Ko, donc jamais avant) | 24 h |
| Choisir un film ou un jour | 1 × `showtimes` | 10 min |
| Vérifier une séance de la liste | 1 × `seating`, plus `map` pour une salle jamais vue | 2 min ; forme des salles : 7 jours |
| S'arrêter sur une séance (200 ms) | `map` et `seating` | 2 min |
| Mise à jour de la séance ouverte, toutes les 2 min | `map` et `seating` | — |
| Jeton | 1 × `token`, renouvelé une fois après un 401 | 2 h, en mémoire |

- Quatre requêtes de front au plus, 120 ms entre deux départs. La liste en utilise trois, la recherche sur tous les jours deux : il reste toujours de la place pour un clic.
- La recherche sur tous les jours ne part que si on la demande, et peut s'arrêter.
- Rien quand l'onglet est caché, ni après une erreur.
- Au premier **403 ou 429**, tout s'arrête pendant 5 min, dans tous les onglets, même après un rechargement. Ensuite, c'est à l'utilisateur de cliquer sur « Réessayer ».

**Mesuré sur le vrai site le 2026-12-23 :** 5 séances vérifiées 2,6 s après l'ouverture, chargement de la page compris ; 87 séances en 32 s.

## Permissions

`storage`, et l'accès à `www.pathe.fr` et `s.pathe.fr`. Rien d'autre.
