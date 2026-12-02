# Architecture

## Choix : extension de navigateur (Manifest V3)

C'est la seule option qui respecte les trois contraintes à la fois :
1. Le plan de salle (`s.pathe.fr/api/seatmap`) n'est **lisible que depuis un navigateur** sur `s.pathe.fr` : Akamai bloque les serveurs, et le CORS bloque les autres origines.
2. **Pas de contournement** d'Akamai.
3. CGU Pathé : usage **personnel et privé** autorisé, **site tiers interdit**.

## Stack

- **WXT** (framework d'extensions, Vite, MV3, Chrome et Firefox depuis une seule base)
- **TypeScript strict**, **Preact** (léger) ou React, **Tailwind**
- **Zod** pour valider les réponses Pathé : si leur format change, on a une erreur claire
- **Vitest** pour les tests, avec des fixtures JSON anonymisées

## Où s'exécute quoi

```
s.pathe.fr/fr/V3335S…/booking          ← page de réservation officielle
  └─ content script (notre extension)
       ├─ injecte un panneau plein écran (Shadow DOM, pour ne pas casser leur CSS)
       ├─ fetch www.pathe.fr/api/…        (cinémas, films, séances : CORS OK)
       ├─ POST /oauth/api/jwt/token        (jeton anonyme, même origine)
       └─ GET  /api/seatmap/…/map + /seating  (plan, même origine)
```

**Point d'entrée :** un bouton de l'extension (ou un raccourci clavier) ouvre `https://s.pathe.fr/fr/V{cinemaId}S{sessionId}/booking` pour la séance choisie, ou la dernière vue. Le content script prend alors le relais et affiche notre écran par-dessus. Un bouton « Fermer » rend la page officielle, pour finir l'achat normalement.

> Variante possible : un bouton « Voir les places » injecté sur les pages film et cinéma de `www.pathe.fr`, qui ouvre `s.pathe.fr` avec notre panneau.

## Découpage

```
src/
  entrypoints/
    s-pathe.content.ts      # content script sur https://s.pathe.fr/*
    popup/                  # petite popup : choix du cinéma par défaut, ouvrir l'écran
  lib/pathe/
    www.ts                  # cinemas(), shows(cinema), showtimes(film, cinema, date)
    seatmap.ts              # token() en cache 2 h, map(cinemaId, sessionId), seating(…)
    schemas.ts              # Zod
    normalize.ts            # brut → types du domaine
    tags.ts                 # tags → badges (VF, VOST, IMAX, 4DX, PMR, Confort…)
    ids.ts                  # parse refCmd → { cinemaId, sessionId }
  lib/cache.ts              # cache mémoire et chrome.storage.session avec TTL
  ui/
    App.tsx  CinemaPicker.tsx  FilmPicker.tsx  DayTabs.tsx
    ShowtimeList.tsx  ShowtimeRow.tsx  OccupancyBar.tsx
    SeatMap.tsx  SeatLegend.tsx
tests/fixtures/             # réponses Pathé anonymisées
```

## Types du domaine

```ts
interface Cinema   { slug: string; id: string /* "3335" */; name: string; city: string; }
interface Film     { slug: string; title: string; posterUrl?: string; }
interface Showtime {
  cinemaId: string; sessionId: string;      // extraits de refCmd
  filmSlug: string; startsAt: string; endsAt: string;
  version: string; badges: string[];
  auditorium: string; capacity: number;
  bookingUrl: string;                        // refCmd
  occupied?: number;                         // rempli par /seating
}
type SeatState = "free" | "taken" | "wheelchair" | "none";
interface Seat { row: number; col: number; label: string; type: string; state: SeatState; companion: boolean; }
interface SeatMap { sessionId: string; room: string; rows: number; cols: number; capacity: number; free: number; seats: Seat[]; fetchedAt: string; }
```

## Flux et budget d'appels

| Action | Appels | Cache |
|---|---|---|
| Ouvrir l'écran | `cinemas` (une fois par jour), `shows` | 24 h, puis 1 h |
| Choisir film et jour | 1 × `showtimes` | 10 min |
| Jauges de la liste de gauche | 1 × `seating` **par séance du jour affichée**, de façon séquentielle, au plus une requête toutes les 500 ms | 2 min |
| Cliquer une séance | 1 × `map` | 2 min |
| Jeton | 1 × `token` | 2 h |

- Pour un film qui a 6 séances dans la journée, ça fait environ 8 appels. **On ne charge jamais les jauges de tous les films** d'un coup.
- Pas de rafraîchissement en arrière-plan quand l'onglet est caché.
- Si on reçoit un 403 ou un 429, on arrête, on affiche « Pathé limite les requêtes » et on n'insiste pas.
