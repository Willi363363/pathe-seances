# API Pathé (non officielle)

Analyse faite le **2026-12-02** sur le Pathé Odysseum (Montpellier), en observant les requêtes du site et en les rejouant.
**Rien n'est documenté par Pathé : chaque point peut casser sans prévenir.**

> **2026-12-23 :** trois requêtes `curl` depuis un serveur cloud, dont `www.pathe.fr/api/cinemas`, ont toutes reçu **403**. Les « ✅ 200 » en `curl` ci-dessous datent du 2026-12-02, depuis une autre connexion : ne pas compter dessus. L'extension n'appelle Pathé que depuis le navigateur.

## Vue d'ensemble

| Domaine | Rôle | Accès hors navigateur (`curl`) | CORS |
|---|---|---|---|
| `www.pathe.fr/api/…` | Cinémas, films, séances | ✅ 200, sans authentification | ✅ lisible depuis `s.pathe.fr` |
| `s.pathe.fr/oauth/api/jwt/token` | Jeton anonyme | ✅ 200 (`POST` avec un corps vide) | même origine |
| `s.pathe.fr/api/seatmap/…`, `/api/order/…` | **Plan de salle** | ❌ **403 Akamai**, même avec un jeton valide | même origine |

**Conséquence :** les séances sont lisibles partout, mais **le plan ne l'est que depuis un navigateur sur `s.pathe.fr`**. C'est pour ça qu'on part sur une extension.

Le site est protégé par **Akamai Bot Manager** (cookies `_abck`, `bm_*`, chemins obfusqués, `akam/…`). **On ne le contourne pas** : voir [LEGAL.md](LEGAL.md).

---

## 1. Cinémas : `GET https://www.pathe.fr/api/cinemas`

Liste de tous les cinémas Pathé (environ 380 Ko).
```json
[{"slug":"cinema-pathe-angers","citySlug":"angers","name":"Pathé Angers","tags":["imax","4dx"],
  "hasPmrService":true,"theaters":[{"name":"…","addressLine1":"…","addressZip":"49100","gpsPosition":{"x":47.47,"y":…}}], …}]
```
- **Odysseum :** `slug = "cinema-pathe-odysseum"`, avec l'ID cinéma `3335` (le `V3335` des liens de réservation)
- À mettre en cache **24 h** (ça ne bouge quasiment pas)

## 2. Films d'un cinéma : `GET https://www.pathe.fr/api/cinema/{cinemaSlug}/shows`

```json
{ "days": { "2026-12-03": {…}, … },
  "shows": { "violent-night-2-48744": { "days": { "2026-12-03": {"tags":[…],"versions":["vf"],"bookable":true} },
             "bookable": true, "isNew": false, "isComingSoon": false, "next24ShowtimesCount": 6, … }, … } }
```
- Clé de `shows` = **slug du film**. `shows[slug].days` donne les dates qui ont des séances.
- Odysseum : 65 films listés.

## 3. Séances d'un film un jour donné : `GET https://www.pathe.fr/api/show/{filmSlug}/showtimes/{cinemaSlug}/{YYYY-MM-DD}`

```json
[{ "time": "2026-12-03 22:15:00", "endTime": "2026-12-04 00:25:00",
   "version": "vf", "tags": ["DEFAULT","GRETA","pmr","confort_peugeot"],
   "status": "available",
   "reservabilityStart": "…", "reservabilityEnd": "2026-12-03T22:35:00+01:00",
   "refCmd": "https://s.pathe.fr/fr/V3335S231809/booking",
   "auditoriumName": "16", "auditoriumCapacity": "143",
   "isMovie": true, "specialShowtimeDetails": null }]
```

| Champ | Usage |
|---|---|
| `time` / `endTime` | Heure locale (Paris), sans fuseau |
| `version` | `vf`, `vost`… |
| `tags` | `4dx`, `imax`, `pmr`, `confort_peugeot`, `GPXP`… (badges) |
| `status` | `available`, ou `soldout` quand Pathé a fermé les ventes, même s'il reste un siège isolé libre sur le plan |
| `auditoriumName` | `1`…`17`, `IMAX`, `4DX` |
| `auditoriumCapacity` | **Capacité de la salle** (chaîne de caractères) |
| `refCmd` | Lien de réservation : `V{cinemaId}S{sessionId}`. **C'est la clé pour le plan de salle** |

⚠️ **Pas de taux de remplissage dans cette API.** Le nombre de places libres vient **uniquement** du plan de salle.

**Odysseum, salles et capacités observées :** 1 (253), 2 (72), 3 (84), 4 (80), 5 (65), 7 (139), 8 (189), 9 (386), 10 (76), 11 (92), 12 (82), 14 (64), 15 (103), 16 (143), 17 (200), IMAX (228), 4DX (128).

> Le paramètre `?language=fr` utilisé par le site est **inutile** (même réponse sans), et `robots.txt` interdit `*language=`. On ne l'envoie pas.

---

## 4. Jeton anonyme : `POST https://s.pathe.fr/oauth/api/jwt/token`

Corps vide. La réponse :
```json
{"access_token":"eyJ…","expires_in":7200,"token_type":"bearer","scope":null}
```
- Le JWT est **anonyme** (`username`, `email`… à `null`, rôle `ROLE_USER_API_JWT`). Il n'y a **pas de connexion**.
- Validité : **2 h**. On le réutilise pour tous les plans pendant ce temps.

## 5. Plan de salle : `GET https://s.pathe.fr/api/seatmap/fr-FR/{cinemaId}/{sessionId}/map` ⭐

En-tête : `Authorization: Bearer <token>`. Sans jeton, la réponse est **401**.
```json
{"maps":[{
  "roomName":"Salle 16","sessionId":"231809",
  "rowCount":13,"colCount":17,
  "seatsTotalCount":143,"seatsAvailable":143,
  "isHandicappedSeats":true,"isStandardSeats":true,"isDuoSeats":false,"isDboxSeats":false,
  "isPremiumSeats":false,"isLogeSeats":false,"isSofaSeats":false,"isTrioSeats":false,
  "sections":[{"number":1,"areaCodeId":"0000000001","type":"CLASSIQUE"}],
  "seats":[[ {"rowIndex":0,"seatIndex":14,"rowName":"A","seatName":"15","seatType":"STD",
              "section":1,"status":1,"seatSide":null,"companion":false,"tooltip":"Fauteuil Confort"}, … ], …]
}]}
```

| Champ | Signification |
|---|---|
| `seats` | Tableau **par rangée** (`seats[row][…]`) |
| `rowIndex`, `seatIndex` | Position dans la grille (`rowCount × colCount`). Les trous = allées |
| `rowName` + `seatName` | Libellé, par exemple `A15` |
| `status` | **`0` = libre, `1` = occupé** (observé : A15 et A16 occupés) |
| `seatType` | `STD` standard, `DIS` PMR (fauteuil roulant), `DUO` et `TRIO` canapé de deux ou trois places (vus à Massy et à La Villette), `NON` pas un siège. Probablement aussi des valeurs D-Box, sofa, loge, selon les flags `is*Seats` |
| `seatSide` | Place dans un canapé : `L` à gauche, `M` au milieu, `R` à droite. `null` pour un fauteuil |
| `companion` | Place accompagnateur PMR |
| `seatsAvailable` | ⚠️ **Ne descend pas avec les ventes** : 143 alors que 2 places étaient prises. À ne pas utiliser |

## 6. Places occupées : `GET https://s.pathe.fr/api/order/fr-FR/{cinemaId}/{sessionId}/seating`

Même jeton.
```json
[{"sessionId":231809,"seatsAvailableCount":143,"seatsOccupied":2,
  "seats":[{"rowIndex":0,"seatIndex":14},{"rowIndex":0,"seatIndex":15}],"duoToSoloActivated":false}]
```
- **La source la plus légère pour la jauge** : `seatsOccupied` et la liste des sièges pris.
- ⚠️ `seats` vaut **`null`** (et non `[]`) tant qu'aucune place n'est vendue (observé le 2026-12-23).
- **Places libres = capacité − `seatsOccupied`.** Le site affichait « **141 places libres** » pour 143 − 2 : ça concorde.

- ⚠️ `/map` marque parfois **plus** de sièges pris que `/seating` : 6 de plus sur une séance sur sept comparées le 2026-12-23. Sans doute des places en cours d'achat. La liste n'utilise que `/seating` ; `/map` la corrige dès qu'on ouvre la séance.

## 7. Titres des films : `GET https://www.pathe.fr/api/shows`

L'API du §2 ne donne que le **slug** (`violent-night-2-48744`), sans titre. L'extension en tire « Violent night 2 », sans accents.
Pour avoir les vrais titres, elle demande une fois par jour `/api/shows`, en attendant `[{slug, title}]` ou `{shows: [{slug, title}]}`. Vérifié le 2026-12-23 : l'extension y lit bien les titres. S'il disparaît ou change de forme, elle garde les titres tirés du slug, sans message d'erreur.

## Ce qui a été vérifié

- Le plan s'affiche **sans choisir de tarif ni de siège** : aucune commande n'est créée, rien n'est bloqué. Ce ne sont que des `GET`.
- Depuis une page `s.pathe.fr` : jeton, `map` et `seating` en 200, et `www.pathe.fr/api/show/…` aussi (CORS ouvert).
- Depuis une page `www.pathe.fr` vers `s.pathe.fr` : **bloqué par CORS** (`Failed to fetch`).
- En `curl` : `www` en 200, jeton en 200, **`map` et `seating` en 403** (« Error from IP … », Akamai).

## Autres endpoints vus (non analysés)

`s.pathe.fr/api/fr-FR/order/{cinemaId}/{sessionId}/booking`, `/api/order/fr-FR/{cinemaId}/settings/theater`, `/api/order/fr-FR/{cinemaId}/{sessionId}/campaigns`, `/api/setting/fr-FR/booking/display`, `www.pathe.fr/api/cms/1.0.0/cinema/{slug}/badges`.
