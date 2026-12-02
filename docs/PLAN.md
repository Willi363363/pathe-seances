# Plan de développement

Chaque phase a un **critère de fin vérifiable**. On ne passe pas à la suivante tant qu'il n'est pas rempli.

---

## Phase 0 : Spike plan de salle (bloquante)

**But :** trouver une source fiable du plan de salle. Tout est détaillé dans [PLAN-DE-SALLE.md](PLAN-DE-SALLE.md).

- [x] Lire les CGU de `achat.cgrcinemas.fr` (usage privé non commercial autorisé)
- [x] Piste A : `seatpreview` → non applicable à CGR (voir AUDIT-PLAN-DE-SALLE.md)
- [ ] **Test manuel du tunnel achat** (HAR + HTML dans `research/`), voir AUDIT-PLAN-DE-SALLE.md
- [ ] Piste B : observer l'app mobile CGR (mitmproxy sur son propre téléphone)
- [ ] Piste C : observer à la main le tunnel d'achat après le choix des tarifs ; vérifier qu'**aucun siège n'est bloqué**
- [ ] Vérifier Q3 (la capacité dans l'URL) · [x] Q4 résolue (85/100)
- [ ] Écrire un script `scripts/spike-seatmap.ts` qui sort un `SeatMap` JSON pour une séance réelle
- [ ] Documenter le résultat dans PLAN-DE-SALLE.md et trancher Q1/Q2 dans DECISIONS.md

**Fini quand :** une commande renvoie le plan d'une séance au bon format, sans panier ni captcha. Sinon, on a décidé formellement du repli.

---

## Phase 1 : Socle et données

- [ ] `create-next-app` (TypeScript, Tailwind, App Router, ESLint), avec Vitest et Zod
- [ ] `lib/cgr/client.ts` : fetch avec User-Agent, timeout de 8 s, 1 retry
- [ ] Schémas Zod et normalisation pour `scheduledMovies`, `movies`, `schedule`
- [ ] Liste des cinémas à partir du sitemap (id, slug, nom, ville)
- [ ] Route Handlers `/api/theaters`, `/api/movies`, `/api/schedule`, avec un cache TTL
- [ ] Fixtures JSON réelles dans `tests/fixtures/` et tests de normalisation (tags → badges, journée de 3h à 3h, séances expirées, complet)

**Fini quand :** `GET /api/schedule?theaterId=P0692&movieId=312529&date=2026-12-02` renvoie des `Showtime[]` propres, et les tests passent.

---

## Phase 2 : Adaptateur plan de salle

- [ ] Implémenter l'adaptateur choisi en phase 0 dans `lib/cgr/seatmap/`
- [ ] `/api/seatmap?showtimeId=…` avec un cache de 2 min
- [ ] Un test avec fixture : le JSON (ou HTML) brut donne le bon `SeatMap`
- [ ] Gestion d'erreur : la source est indisponible, on bascule sur `source: "estimated"`

**Fini quand :** le plan d'une séance réelle s'affiche en JSON via l'API locale.

---

## Phase 3 : Interface

- [ ] `TheaterPicker` (recherche, cinéma mémorisé), `MoviePicker`, `DayTabs`
- [ ] `ShowtimeList` avec badges, jauge et COMPLET ; filtres VF/VOST/3D/ICE ; navigation ↑/↓
- [ ] `SeatMap` en SVG, avec légende, total des places libres, heure de mise à jour et bouton « Réserver sur CGR »
- [ ] Sélection par défaut : la prochaine séance non expirée et non complète
- [ ] Préchargement du plan des séances voisines au survol
- [ ] États : chargement, vide, erreur, plan indisponible (voir [UI.md](UI.md))
- [ ] Responsive mobile

**Fini quand :** sur `localhost`, on choisit cinéma, film et jour, on change de séance en un clic, et le plan se met à jour en moins de 1 s quand il est en cache.

---

## Phase 4 : Finitions

- [ ] Rafraîchissement automatique (2 min, uniquement onglet visible)
- [ ] Accessibilité : navigation clavier, contrastes, `aria-label` sur les sièges
- [ ] README : installation et captures d'écran
- [ ] Alerte (log ou bandeau) si un schéma Zod échoue, ce qui signale que CGR a changé son format

---

## Plus tard (v2, voir DECISIONS.md)
Comparaison multi-cinémas · alertes de places · PWA · mise en ligne, seulement après avoir relu LEGAL.md.
