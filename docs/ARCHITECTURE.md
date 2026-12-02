# Architecture

## Stack

- **Next.js** (App Router), avec **TypeScript strict**
- **Tailwind CSS**, et shadcn/ui pour les sélecteurs
- **TanStack Query** côté client (cache, rafraîchissement, préchargement des séances voisines)
- **Zod** pour valider les réponses CGR : si leur format change, l'erreur est claire au lieu d'un plantage dans l'interface
- **Vitest** pour les tests, avec les fixtures JSON des réponses CGR
- Déploiement : en local d'abord, Vercel plus tard (et seulement après avoir relu [LEGAL.md](LEGAL.md))

## Pourquoi un backend

Les endpoints CGR n'envoient pas d'en-tête CORS, et le plan de salle demandera peut-être des cookies ou du parsing HTML. On garde donc **tous les appels vers CGR côté serveur**, dans les Route Handlers de Next.

## Découpage

```
src/
  app/
    page.tsx                  # l'écran unique
    api/
      theaters/route.ts       # liste des cinémas (sitemap, mise en cache 24 h)
      movies/route.ts         # ?theaterId=…  → films programmés et leurs fiches
      schedule/route.ts       # ?theaterId=…&movieId=…&date=…  → séances normalisées
      seatmap/route.ts        # ?showtimeId=…  → SeatMap (source à définir en phase 0)
  lib/
    cgr/
      client.ts               # fetch vers CGR : User-Agent, timeout, retry léger
      schemas.ts              # schémas Zod des réponses brutes
      normalize.ts            # brut → types du domaine
      tags.ts                 # tags → badges (VF, VOST, 3D, ICE…)
      seatmap/                # un adaptateur par source (voir PLAN-DE-SALLE.md)
    cache.ts                  # cache mémoire avec TTL (LRU)
  components/
    TheaterPicker.tsx  MoviePicker.tsx  DayTabs.tsx
    ShowtimeList.tsx   ShowtimeRow.tsx  OccupancyBar.tsx
    SeatMap.tsx        SeatLegend.tsx
  types.ts
tests/fixtures/               # réponses CGR réelles, anonymisées
```

## Types du domaine

```ts
interface Theater { id: string; slug: string; name: string; city: string; }
interface Movie   { id: string; title: string; posterUrl?: string; runtimeMin?: number; }
interface Showtime {
  id: string;            // id CGR
  movieId: string;
  theaterId: string;
  startsAt: string;      // ISO, heure de Paris
  screenName: string;
  badges: string[];      // "VF", "VOST", "3D", "ICE"…
  occupancyRate: number; // 0–100
  isFull: boolean;
  isExpired: boolean;
  bookingUrl: string;
}
// SeatMap : voir PLAN-DE-SALLE.md
```

## Cache (pour respecter le site CGR)

| Donnée | TTL |
|---|---|
| Liste des cinémas | 24 h |
| Films et fiches | 6 h |
| Séances (`schedule`) | 5 min |
| Plan de salle | 2 min, et uniquement à la demande (séance sélectionnée) |

Pas de crawl en arrière-plan : on n'appelle CGR **que** quand un utilisateur regarde.
