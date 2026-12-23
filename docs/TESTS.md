# Tests

**Aucun test automatique n'appelle Pathé.** Ils utilisent des réponses reconstruites d'après [API-PATHE.md](API-PATHE.md). Ils prouvent donc que l'extension fait ce qu'on veut *si* Pathé répond comme documenté ; la dernière partie de cette page couvre le reste.

## Tests rapides

```bash
npm test
```

| Dossier | Ce qui est vérifié |
|---|---|
| `tests/unit/normalize.test.ts` | Réponses Pathé → films, séances, plan ; places libres ; valeurs inconnues |
| `tests/unit/clients.test.ts` | Budget d'appels, cache, jeton, arrêt sur 403/429, erreurs, page à ouvrir |
| `tests/unit/helpers.test.ts` | Heure de Paris, liens de réservation, badges, filtres |
| `tests/ui/App.test.tsx` | Comportement de l'écran : sélection, clavier, filtres, rafraîchissement, erreurs |

## Tests dans de vrais navigateurs

La première fois, sur ta machine :

```bash
npx playwright install chromium
```

Puis :

```bash
npm run test:e2e
```

`tests/mock/pathe-server.ts` remplace `www.pathe.fr` et `s.pathe.fr` en local, avec leurs règles : CORS fermé sur `s`, jeton obligatoire, 403 si la requête ne vient pas d'une page `s.pathe.fr`.

Les tests Firefox sont **ignorés** si `FIREFOX_BIN` n'est pas défini :

```bash
FIREFOX_BIN=/chemin/vers/firefox npm run test:e2e
```

## Vérification sur le vrai site

À faire une fois dans chaque navigateur, puis après chaque alerte « format ».

1. [ ] Sur `www.pathe.fr`, ouvre une page film : le bouton « Voir les places » apparaît. *(sinon : la forme de l'adresse a changé, `filmSlugFromPath`)*
2. [ ] Clique dessus : l'écran s'ouvre sur ce film. *(sinon : Q9)*
3. [ ] Les titres des films ont leurs accents. *(sinon : Q10, sans gravité)*
4. [ ] Les jauges se remplissent une par une, sans « Pathé limite les requêtes ». *(sinon : Q4 et Q5)*
5. [ ] Clique sur « Réserver cette séance », et compare avec le plan officiel :
   - [ ] même nombre de places libres ;
   - [ ] mêmes sièges pris ;
   - [ ] **même sens** : l'écran et la rangée A sont du même côté *(sinon : Q8, constante `SCREEN`)*.
6. [ ] Refais l'étape 5 pour une séance **IMAX**, une **4DX** et une séance **presque complète**. Un siège marqué ★ est un type inconnu : note son type, affiché dans l'infobulle (Q2).
7. [ ] Ferme l'écran avec Échap : la page officielle marche normalement.
8. [ ] Depuis un onglet quelconque, clique sur l'icône : l'écran s'ouvre.
