# Plan de développement

Chaque phase a un **critère de fin vérifiable**.

---

## Phase 0 : Spike extension (court)

- [x] API séances `www.pathe.fr` identifiées et testées (voir API-PATHE.md)
- [x] Plan de salle : `jwt/token` + `seatmap/…/map` + `order/…/seating`, en GET seulement, aucune commande créée
- [x] Vérifié : bloqué côté serveur (Akamai 403), OK depuis une page `s.pathe.fr`, `www` lisible depuis `s` (CORS)
- [ ] Extension minimale (WXT) : un content script sur `s.pathe.fr` qui fait `console.log` du plan d'une séance codée en dur
- [ ] Tester Q4 (profil neuf) et Q5 (une dizaine d'appels `seating` à la suite)
- [ ] Sauvegarder des fixtures anonymisées : `showtimes`, `map`, `seating`, dont une séance **IMAX** et une **4DX**

**Fini quand :** l'extension chargée en mode développeur affiche dans la console le plan d'une séance d'Odysseum.

---

## Phase 1 : Données

- [ ] `lib/pathe/www.ts` : `cinemas()`, `shows(cinema)`, `showtimes(film, cinema, date)`
- [ ] `lib/pathe/seatmap.ts` : `token()` (cache 2 h, renouvelé après un 401), `map()`, `seating()`
- [ ] Schémas Zod et normalisation (badges, `refCmd` → ids, `seatType` → état)
- [ ] Cache avec TTL et **file d'appels** (1 requête toutes les 500 ms au plus, arrêt sur 403 ou 429)
- [ ] Tests Vitest sur les fixtures

**Fini quand :** les tests passent, et un script de dev affiche les séances de demain à Odysseum avec leurs places libres.

---

## Phase 2 : Interface

- [ ] Panneau injecté en Shadow DOM, avec un bouton Fermer
- [ ] `CinemaPicker` (Odysseum par défaut), `FilmPicker`, `DayTabs`
- [ ] `ShowtimeList` avec badges, jauge, COMPLET et filtres ; navigation ↑/↓
- [ ] `SeatMap` en SVG avec légende, nombre de places libres, horodatage, ↻
- [ ] « Réserver cette séance » : ferme le panneau sur la bonne page `s.pathe.fr`
- [ ] États : chargement, vide, erreurs, 403 ou 429 (voir UI.md)

**Fini quand :** sur Chrome, on choisit Odysseum, un film et un jour, on change de séance en un clic, et le plan se met à jour.

---

## Phase 3 : Finitions

- [ ] Popup : cinéma par défaut, bouton Ouvrir, raccourci clavier
- [ ] Build Firefox
- [ ] Accessibilité : clavier, contrastes, `aria-label` sur les sièges
- [ ] Alerte si un schéma Zod échoue (Pathé a changé son format)
- [ ] README : installation en mode développeur, captures

---

## Plus tard
Bouton injecté sur `www.pathe.fr` · comparaison entre cinémas · alerte de places libérées (attention au budget d'appels).
