# Tests

**Aucun test automatique n'appelle Pathé.** Ils utilisent des réponses reconstruites d'après [API-PATHE.md](API-PATHE.md). Ils prouvent donc que l'extension fait ce qu'on veut *si* Pathé répond comme documenté ; la dernière partie de cette page couvre le reste.

## Tests rapides

```bash
npm test
```

| Dossier | Ce qui est vérifié |
|---|---|
| `tests/unit/normalize.test.ts` | Réponses Pathé → films, séances, plan ; places libres ; valeurs inconnues |
| `tests/unit/adjacent.test.ts` | Places côte à côte, allées, choix des meilleures |
| `tests/unit/clients.test.ts` | File d'appels, cache, forme des salles, jeton, arrêt sur 403/429, page à ouvrir |
| `tests/unit/helpers.test.ts` | Heure de Paris, liens de réservation, badges, filtres |
| `tests/ui/App.test.tsx` | L'écran : réponses, sélection, tous les jours, téléphone, clavier, erreurs |

## Tests dans de vrais navigateurs

La première fois :

```bash
npx playwright install chromium webkit
```

Puis :

```bash
npm run test:e2e
```

| Fichier | Navigateur |
|---|---|
| `chromium-*.test.ts` | L'extension dans Chromium, ou dans un autre navigateur de la même famille |
| `firefox.test.ts` | L'extension dans Firefox ; ignoré sans `FIREFOX_BIN` |
| `telephone.test.ts` | Le script, aux dimensions d'un iPhone (moteur de Safari) et d'un Android |
| `captures.test.ts` | Refait les images de `docs/captures` ; ignoré sans `CAPTURES=1` |

`tests/mock/pathe-server.ts` remplace `www.pathe.fr` et `s.pathe.fr` en local, avec leurs règles : CORS fermé sur `s`, jeton obligatoire, 403 si la requête ne vient pas d'une page `s.pathe.fr`.

Pour choisir le navigateur, on donne son chemin :

```bash
FIREFOX_BIN=/chemin/vers/firefox BROWSER_BIN=/chemin/vers/opera npm run test:e2e
```

**2026-12-23, sous Windows :** tout passe dans Chromium 153, Edge 159, Opera GX 142, Firefox 162 et WebKit 26.6.

## Recharger l'extension pendant une mise au point

Un build d'essai peut se recharger sans passer par `chrome://extensions` :

```bash
WXT_ESSAI=1 npm run build
```

Puis, dans la console d'une page `s.pathe.fr` : `document.dispatchEvent(new Event("pathe-seances:recharger"))`, et recharge la page. Refais un `npm run build` normal ensuite : il ne contient pas cette commande.

## Vérification sur le vrai site

À faire une fois dans chaque navigateur, puis après chaque alerte « format ». Sauf mention contraire, les essais ci-dessous ont été faits à **Odysseum (Montpellier)**.

**Chrome, 2026-12-23 :** étapes 1 à 7 réussies. Mêmes places libres et mêmes sièges que la page officielle en salle 1 (138), 4DX (73) et IMAX (35) ; une séance `soldout` y est bien annoncée complète. Trois défauts trouvés et corrigés : écran caché par le menu de Pathé, séance sans aucune vente, statut `soldout`.

**Chrome, même jour, après la refonte :** 5 séances vérifiées en 2,6 s, 87 en 32 s, sans blocage. Sur 7 séances ouvertes, 6 donnent le même nombre de places dans la liste et sur le plan ; la dernière a été corrigée à l'ouverture (places en cours d'achat).

**Chrome, version finale :** « Bien placées » garde 79 séances sur 14 jours, sans blocage. Les flèches et Échap répondent même quand le focus est sur la page de Pathé. « Réserver » ouvre la bonne séance, avec les mêmes sièges et le même nombre de places libres que la page officielle (salle 7, 94).

**Firefox, même jour :** le bouton apparaît sur la page film ; la liste, le plan et les places conseillées s'affichent (étapes 1, 3 et 4).

**Autres cinémas, Chrome, même jour :** la liste et le plan s'affichent à la Comédie, au Palace, à La Villette et à Massy. À la Comédie, mêmes sièges et même nombre de places que la page officielle (salle 2, 77). À Massy et à La Villette, l'extension conseillait deux moitiés de canapés différents : corrigé, puis revérifié. Mêmes sièges pris que la page officielle dans les deux salles, et même nombre de places à La Villette (IMAX, 290). À Massy, l'extension en compte une de moins (206 au lieu de 207) : la capacité annoncée par Pathé (233) est inférieure d'un siège au plan.

**Restent à voir :** l'icône (étape 8), les étapes 2 et 5 à 8 dans Firefox, et de vrais téléphones.

1. [ ] Sur `www.pathe.fr`, ouvre une page film : le bouton « Voir les places » apparaît. *(sinon : la forme de l'adresse a changé, `filmSlugFromPath`)*
2. [ ] Clique dessus : l'écran s'ouvre sur ce film. *(sinon : Q9)*
3. [ ] Les titres des films ont leurs accents. *(sinon : Q10, sans gravité)*
4. [ ] La liste se remplit, sans « Pathé limite les requêtes ». *(sinon : Q4 et Q5)*
5. [ ] Clique sur « Réserver cette séance », et compare avec le plan officiel :
   - [ ] même nombre de places libres ;
   - [ ] mêmes sièges pris ;
   - [ ] **même sens** : l'écran et la rangée A sont du même côté *(sinon : Q8, constante `SCREEN`)*.
6. [ ] Refais l'étape 5 pour une séance **IMAX**, une **4DX** et une séance **presque complète**. Refais-la aussi dans une salle à **canapés**. Un siège marqué ★ est un type inconnu : note son type, affiché dans l'infobulle (Q2).
7. [ ] Ferme l'écran avec Échap : la page officielle marche normalement.
8. [ ] Depuis un onglet quelconque, clique sur l'icône : l'écran s'ouvre.
