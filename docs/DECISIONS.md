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

## Questions ouvertes

- [ ] **Q1** Quelles sont les autres valeurs de `status` dans les séances (`full`, `soldout` ?) → à observer sur une séance complète
- [ ] **Q2** `seatType` : liste complète (`STD`, `DIS`, `NON` vus). Faut-il gérer duo, D-Box, sofa, trio et loge ? Le 4DX et l'IMAX sont à tester
- [ ] **Q3** Le `map` peut-il remplacer `seating` (son `status` par siège suffit-il) ? On a vu `status: 1` sur les sièges pris, donc probablement oui
- [ ] **Q4** L'extension marche-t-elle sans « réchauffer » Akamai, par exemple ouverte directement sur `s.pathe.fr` dans un profil neuf ? À tester en phase 0
- [ ] **Q5** Que se passe-t-il au-delà de N appels `seating` rapprochés (rate limit Akamai) ? Il faut calibrer le budget
- [x] **Q6** Point d'entrée : voir D12
- [ ] **Q8** Dans quel sens Pathé dessine-t-il la salle ? UI.md disait « écran en bas », mais son wireframe le montrait en haut. Le code suit le texte
- [ ] **Q9** `www.pathe.fr/api/…` répond-il au service worker de l'extension ? Sinon, l'icône ne marche que depuis une page `s.pathe.fr`
- [ ] **Q10** `/api/shows` donne-t-il les titres (API-PATHE.md §7) ?
- [ ] **Q7** Plus tard : comparer Odysseum avec d'autres Pathé de Montpellier ; alerte « places libérées »
