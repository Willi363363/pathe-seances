# Décisions et questions ouvertes

## Décisions (2026-12-02)

| # | Décision | Pourquoi |
|---|---|---|
| D1 | **Pathé**, et plus CGR. Cinéma prioritaire : **Odysseum (Montpellier)** | Besoin réel de l'utilisateur ; le premier cadrage sur CGR était une erreur |
| D2 | Un seul écran : séances à gauche, **plan de salle réel** à droite | Le besoin de départ |
| D3 | Forme : **extension de navigateur MV3** (WXT), et non un site | Le plan n'est lisible que depuis un navigateur sur `s.pathe.fr` (Akamai, CORS, robots.txt) ; les CGU interdisent un site tiers |
| D4 | Séances : `www.pathe.fr/api/show/{film}/showtimes/{cinema}/{date}` | JSON sans authentification, donne la salle, la capacité et `refCmd` |
| D5 | Plan : `s.pathe.fr/api/seatmap/fr-FR/{cine}/{session}/map` avec un jeton anonyme | Testé : GET seul, aucune commande créée, rien n'est bloqué |
| D6 | Jauges de la liste : `…/seating` (`seatsOccupied`) | Plus léger que `map` ; places libres = capacité − occupés |
| D7 | Repo renommé **`pathe-seances`**, privé, tout sur `main` | Clarté ; projet solo |
| D8 | Aucun contournement d'Akamai, et un budget d'appels | CGU §5 ; respect du service |

## Décisions (2026-12-23)

| # | Décision | Pourquoi |
|---|---|---|
| D9 | Odysseum par défaut, **avec un sélecteur** pour les autres Pathé | Choix de l'utilisateur. L'ID numérique d'un cinéma se lit dans `refCmd`, donc aucune table à maintenir |
| D10 | Entrée par **film, puis séances** | Choix de l'utilisateur ; environ 8 appels par consultation |
| D11 | **Chrome et Firefox**, MV3 pour les deux | Choix de l'utilisateur ; un seul code |
| D12 | **Icône et bouton sur `www.pathe.fr`** (répond à Q6). Pas de popup | Choix de l'utilisateur ; l'icône ouvre directement l'écran, un clic de moins |
| D13 | Le bouton est **flottant** et ne dépend que de l'adresse `/films/{slug}` | Il ne casse pas si Pathé refait ses pages |
| D14 | Un siège est pris si `map` **ou** `seating` le dit | Tant que Q3 est ouverte, mieux vaut annoncer une place de moins qu'une place déjà vendue |
| D15 | **CSS simple** et non Tailwind | Un seul écran, isolé en Shadow DOM : Tailwind n'apportait rien |
| D16 | Pause de **5 min** après un 403 ou un 429, gardée sur le disque | Recharger la page ne doit pas permettre d'insister |
| D17 | La question de départ devient **« combien de places côte à côte ? »** | C'est le vrai besoin : pour un gros film, trouver deux places voisines prenait une demi-heure |
| D18 | **4 requêtes de front**, 120 ms entre deux départs, au lieu d'une toutes les 500 ms | 5 séances vérifiées en 2,6 s ; avant, 8 en 8,9 s. 87 séances d'affilée sans blocage |
| D19 | La **forme des salles** est gardée 7 jours | Une seule requête par séance au lieu de deux |
| D20 | La barre montre les places **libres**, et le vert est réservé aux **bonnes** places | On repère une bonne séance sans lire |
| D21 | Un **script utilisateur** pour l'iPhone, avec le même écran | Safari n'accepte pas d'extension hors App Store |
| D22 | Un **canapé** se prend en entier, sauf à deux dans un canapé de trois | Deux places qui se touchent peuvent être les moitiés de deux canapés différents : on ne serait pas ensemble |

## Questions ouvertes

- [x] **Q1** Une séance complète a le statut `soldout` (vu le 2026-12-23, IMAX de 19:30). Il restait un siège marqué libre, mais la page officielle disait « séance complète » : `soldout` l'emporte donc sur le compte des sièges
- [ ] **Q2** `seatType` : liste complète. L'IMAX et la 4DX d'Odysseum n'ont que des types déjà connus (vu le 2026-12-23). `DUO` et `TRIO` vus à Massy et à La Villette, le même jour. Restent D-Box, sofa et loge
- [x] **Q3** `map` et `seating` ne disent pas toujours la même chose : `map` compte aussi des sièges en cours d'achat (2026-12-23). On garde donc les deux pour la séance ouverte
- [ ] **Q4** L'extension marche-t-elle sans « réchauffer » Akamai, par exemple ouverte directement sur `s.pathe.fr` dans un profil neuf ? À tester en phase 0
- [x] **Q5** 87 séances sur 14 jours, environ 3 par seconde pendant 32 s : aucun 403 ni 429 (2026-12-23)
- [x] **Q6** Point d'entrée : voir D12
- [x] **Q8** Écran en bas, comme sur la page officielle (comparé le 2026-12-23, salle 1)
- [x] **Q9** `www.pathe.fr/api/…` répond bien au service worker : le bouton « Voir les places » ouvre l'écran (2026-12-23)
- [x] **Q10** `/api/shows` donne les vrais titres, avec accents et ponctuation (2026-12-23)
- [ ] **Q7** Plus tard : comparer Odysseum avec d'autres Pathé de Montpellier ; alerte « places libérées »
