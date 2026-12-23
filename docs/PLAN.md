# Plan de développement

## Fait (v0.1, 2026-12-23)

- [x] API Pathé identifiées (API-PATHE.md)
- [x] Données : clients `www` et `s`, schémas Zod, cache, file d'appels, arrêt sur 403 ou 429
- [x] Écran complet : cinéma, film, jour, liste avec jauges, filtres, plan SVG, états d'erreur
- [x] Ouverture par l'icône, le raccourci, et le bouton sur les pages film de `www.pathe.fr`
- [x] Builds Chrome et Firefox
- [x] Clavier, libellés pour lecteurs d'écran, états lisibles sans la couleur
- [x] Tests unitaires, tests de l'écran, tests dans Chromium et Firefox

## À faire : valider sur le vrai site

Tout a été testé contre un **faux serveur**, écrit d'après API-PATHE.md. Il reste à :

- [ ] Suivre la [liste de vérification](TESTS.md#vérification-sur-le-vrai-site) dans Chrome, puis dans Firefox
- [ ] Remplacer les fixtures reconstruites par de vraies réponses anonymisées, dont une séance **IMAX**, une **4DX** et une **complète**
- [ ] Répondre aux questions ouvertes de [DECISIONS.md](DECISIONS.md)

**Fini quand :** sur Chrome, avec le vrai site, on choisit un film à Odysseum, on change de séance en un clic, et le nombre de places libres est le même que sur la page officielle.

## Plus tard

Comparaison entre cinémas · alerte de places libérées (attention au budget d'appels).
