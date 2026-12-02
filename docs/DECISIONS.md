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

## Questions ouvertes

- [ ] **Q1** Quelles sont les autres valeurs de `status` dans les séances (`full`, `soldout` ?) → à observer sur une séance complète
- [ ] **Q2** `seatType` : liste complète (`STD`, `DIS`, `NON` vus). Faut-il gérer duo, D-Box, sofa, trio et loge ? Le 4DX et l'IMAX sont à tester
- [ ] **Q3** Le `map` peut-il remplacer `seating` (son `status` par siège suffit-il) ? On a vu `status: 1` sur les sièges pris, donc probablement oui
- [ ] **Q4** L'extension marche-t-elle sans « réchauffer » Akamai, par exemple ouverte directement sur `s.pathe.fr` dans un profil neuf ? À tester en phase 0
- [ ] **Q5** Que se passe-t-il au-delà de N appels `seating` rapprochés (rate limit Akamai) ? Il faut calibrer le budget
- [ ] **Q6** Point d'entrée : popup seule, ou aussi un bouton injecté sur `www.pathe.fr` ?
- [ ] **Q7** Plus tard : comparer Odysseum avec d'autres Pathé de Montpellier ; alerte « places libérées »
