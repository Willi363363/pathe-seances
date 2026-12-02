# Décisions et questions ouvertes

## Décisions (2026-12-02)

| # | Décision | Pourquoi |
|---|---|---|
| D1 | Écran unique : séances à gauche, plan de salle à droite | C'est le besoin de départ : changer de séance sans changer de page |
| D2 | **Plan de salle obligatoire en v1** | Exigence explicite ; un simple % ne suffit pas |
| D3 | Next.js + TypeScript + Tailwind, proxy dans les Route Handlers | Une seule app ; il faut un backend (pas de CORS, cookies ou HTML pour le plan) |
| D4 | Repo GitHub **privé** `cgr-seances` | Les CGU CGR interdisent la reproduction : on reste en usage perso |
| D5 | Source des séances : `api/gatsby-source-boxofficeapi/schedule` | JSON, sans auth, contient salle, tags et remplissage |
| D6 | Phase 0 = spike plan de salle, **bloquante** | C'est le seul vrai risque technique du projet |
| D7 | Plan via le tunnel `achat.cgrcinemas.fr` (GET + POST 1 place, lecture de `var seats`) | Testé : pas de blocage, pas de captcha, JSON inline (2026-12-02) |
| D8 | Panneau droit à 2 modes : **plan réel** (salle numérotée) / **jauge** (placement libre) | Beaucoup de salles CGR sont en placement libre : il n'y existe aucun plan |
| D9 | Cache « numéroté ou non » par `(cinéma, ID de salle)` | Impossible à savoir avant le POST ; ça change rarement |

## Questions ouvertes

- [x] **Q1** Source du plan de salle → **tunnel d'achat** (D7), voir [RESULTAT-TEST-PLAN-DE-SALLE.md](RESULTAT-TEST-PLAN-DE-SALLE.md)
- [x] **Q2** ~~Repli plan estimé ?~~ → plus nécessaire pour les salles numérotées. Pour le placement libre : jauge seule (D8), pas de faux plan
- [x] **Q3** ~~`/156/` = capacité ?~~ → **non, c'est l'ID de la salle**
- [x] **Q4** ~~Valeur quand c'est complet ?~~ → règle officielle du bundle : `<85` OK, `85–99` Presque complet, `≥100` Complet (voir AUDIT-PLAN-DE-SALLE.md)
- [ ] **Q5** Choisit-on d'abord le cinéma (par défaut, mémorisé) ou d'abord le film ? Proposition : cinéma d'abord, avec une bascule possible.
- [ ] **Q6** Multi-cinémas : comparer la même séance dans 2 ou 3 cinémas proches ? (v2)
- [ ] **Q7** Alertes « il reste moins de N places » ou « une place s'est libérée » ? (v2, demande du polling, attention à la charge sur CGR)
- [ ] **Q8** PWA installable sur le téléphone ?
