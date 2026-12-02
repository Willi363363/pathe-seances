# API interne de cgrcinemas.fr

Analyse faite le **2026-12-02** en observant les requêtes réseau du site. Rien de tout ça n'est documenté officiellement : **chaque point peut casser sans prévenir**.

## Contexte technique

- Le site est construit par **Webedia Movies Pro** (le groupe d'Allociné) avec le moteur **BoxOffice** (`app.boxoffice.com`). Le front est en **Gatsby**.
- Le front appelle un proxy JSON : `https://www.cgrcinemas.fr/api/gatsby-source-boxofficeapi/<endpoint>`.
- **Pas d'authentification** : un `curl` simple avec un User-Agent navigateur renvoie 200.
- **Pas d'en-tête CORS** (`Access-Control-Allow-Origin` absent), donc il faut appeler ces endpoints **côté serveur**.
- `cache-control: no-cache` : ces données sont « live ».
- L'achat se fait sur un **autre système**, `achat.cgrcinemas.fr`, en HTML serveur avec jQuery, encodé en ISO-8859-1. Voir [PLAN-DE-SALLE.md](PLAN-DE-SALLE.md).

## Identifiants

- **Cinéma (`theaterId`)** : un code Allociné du type `P0692`, `W8010`, `B0261`. Dans les URLs du site, il apparaît en minuscules : `/theaters/p0692-cgr-blagnac-toulouse/`.
  - Liste complète : `https://www.cgrcinemas.fr/sitemap-0.xml` (les entrées `/theaters/…`).
- **Film (`movieId`)** : l'identifiant Allociné, par exemple `312529`. Les IDs `1000xxxxxx` sont des contenus propres au circuit (événements, opéras, etc.).

## Endpoints

### `GET scheduledMovies?theaterId=P0692[&includeAllMovies=true]`
Renvoie les films programmés dans un cinéma.
```json
{ "movieIds": { "titleAsc": ["313265", "..."], "releaseAsc": [...], "releaseDesc": [...] }, ... }
```

### `GET movies?basic=false&castingLimit=3&ids=312529&ids=…`
Renvoie les fiches des films : titre, affiche, durée, genres, casting. Les requêtes du site groupent environ 50 IDs à la fois.

### `GET participatingTheaters?movieIds=312529`
Renvoie les cinémas qui passent ce film.
```json
["B0261", "P0096", "P0692", "..."]
```

### `GET schedule?theaters=<json>&from=<iso>&to=<iso>[&movieIds=…][&includeAllMovies=true]` ⭐
**L'endpoint principal.** Les paramètres doivent être encodés en URL :
- `theaters={"id":"P0692","timeZone":"Europe/Paris"}`
- `from=2026-12-02T03:00:00&to=2026-12-03T03:00:00` : une « journée ciné » va de 3h à 3h.

Réponse (abrégée) :
```json
{
  "P0692": {
    "schedule": {
      "312529": {
        "2026-12-02": [
          {
            "id": "312529-2026-12-02 14:10:00-Localization.Language.French,Showtime.Accessibility.Accessible",
            "startsAt": "2026-12-02T14:10:00",
            "tags": ["Localization.Language.French", "Showtime.Accessibility.Accessible"],
            "isExpired": false,
            "data": { "ticketing": [{ "urls": ["https://achat.cgrcinemas.fr/blagnac/r/576702"], "type": "DESKTOP", "provider": "default" }] },
            "occupancy": { "rate": 4 },
            "screen": { "name": "Salle 02" },
            "nextShowtimes": []
          }
        ]
      }
    },
    "showtimesDates": ["2026-12-02"]
  }
}
```

Champs utiles :
| Champ | Usage |
|---|---|
| `startsAt` | Heure locale, sans fuseau |
| `screen.name` | Nom de la salle |
| `tags` | Version et format (voir ci-dessous) |
| `occupancy.rate` | **Taux de remplissage en %**. `<85` OK, `85–99` presque complet, `≥100` complet. ⚠️ Valeurs aberrantes observées (`-35`) : **borner à [0, 100]** |
| `isExpired` | Séance passée |
| `data.ticketing[0].urls[0]` | Lien court vers l'achat, `achat.cgrcinemas.fr/<slug>/r/<sessionId>` |

### Autres endpoints vus (non analysés)
`events`, `moviesComingSoon`, `posterColors?urls=…`

## Tags connus

Ces constantes viennent du bundle JS du site :
```
Localization.Language.French      → VF
Localization.Version.Original     → VO
Showtime.Accessibility.Subtitled  → ST / VOST
Format.Sound.Dubbed
Localization.Songs.Original
Auditorium.Experience.Ice         → salle ICE
Auditorium.Experience.DolbyAtmos
Auditorium.Experience.Luxury
Auditorium.Experience.InfinityVision
Format.Projection.3d / .4k / .HFR
Showtime.Accessibility.Accessible       → accès PMR
Showtime.Accessibility.AudioDescription
Showtime.Accessibility.OpenCaption
```

## Lien d'achat

`https://achat.cgrcinemas.fr/blagnac/r/576702` → **307** →
`https://achat.cgrcinemas.fr/blagnac/reserver/F629749/D1796217000/VF/156/`

Hypothèses à vérifier :
- `F629749` : l'ID du film dans le système de caisse (différent de l'ID Allociné)
- `D1796217000` : le timestamp Unix de la séance
- `VF` : la version
- `156` : **l'ID de la salle** (vérifié : deux séances dans la même salle ICE ont toutes les deux `162`). Ce n'est pas la capacité

Ce lien ouvre l'étape 2 du tunnel, « Sélection des places » : choix des tarifs, avec 9 places maximum par tarif.

## Règles d'appel qu'on s'impose

Voir [LEGAL.md](LEGAL.md). En résumé : appels côté serveur uniquement, cache, faible fréquence, User-Agent honnête.
