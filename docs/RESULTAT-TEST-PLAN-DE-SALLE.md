# Résultat du test : plan de salle CGR ✅

> Test réalisé le **2026-12-02** dans le navigateur, puis reproduit en `curl`. Aucun siège n'a été cliqué, aucun paiement fait, aucune donnée personnelle saisie.
> Il complète [AUDIT-PLAN-DE-SALLE.md](AUDIT-PLAN-DE-SALLE.md) et répond à ses 4 questions bloquantes.

## Verdict

**La voie 1 (le tunnel d'achat) fonctionne et peut être automatisée.**

| Question | Réponse |
|---|---|
| 1. Afficher le plan bloque-t-il un siège ? | **Non.** `sieges_choisis = []` (aucune présélection), et le taux de remplissage de l'API est resté identique avant et après (0 %, 0 %, 2 %) |
| 2. Captcha à la validation des tarifs ? | **Non.** Aucun appel reCAPTCHA. Le POST passe en `curl` simple avec un cookie de session |
| 3. Format du plan ? | **Un tableau JSON inline** dans la page HTML : `var seats = [ … ];`. Aucun XHR séparé |
| 4. Toutes les salles sont-elles numérotées ? | **Non, et c'est la grosse surprise.** Ça dépend du cinéma et de la salle (voir plus bas) |

## Le flux qui marche (reproduit en `curl`)

```bash
UA="Mozilla/5.0 (X11; Linux x86_64)"
# 1. Le lien court de l'API schedule redirige vers la page des tarifs et pose le cookie cc_sess
curl -s -A "$UA" -c cj -b cj -L "https://achat.cgrcinemas.fr/blagnac/r/577313" -o tarifs.html
#    → URL finale : https://achat.cgrcinemas.fr/blagnac/reserver/F605274/D1796328000/VO/162/
# 2. Dans tarifs.html, lire l'ID d'un tarif (form#ffselplace, champ tarif[<id>])
# 3. POST de 1 place sur la même URL
curl -s -A "$UA" -c cj -b cj -e "$URL" \
  --data-urlencode 'tarif[30931]=1' --data-urlencode 'valid=1' "$URL" -o plan.html
# 4. plan.html contient soit `var seats = [...]` (numéroté), soit la classe `sans_placement` (placement libre)
```

- **1 GET et 1 POST** par séance, environ 80 Ko de HTML. Pas besoin de JS ni de navigateur headless.
- Le choix du tarif : prendre `TARIF NORMAL` si on le trouve, sinon **un tarif ouvert à tous**. Les tarifs Club ou « Happy » peuvent ne pas exister ou demander une connexion. À Bordeaux, `tarif[2506822]` a marché alors que le premier tarif ne passait pas.
- Le dernier segment de l'URL (`/160/`, `/162/`) est **l'ID de la salle**, pas sa capacité : les deux séances ICE de Blagnac ont toutes les deux `162`. (**Q3 résolue.**)

## Format d'un siège

```json
{"x":10.5,"y":8.5,"color":"#ccc","seatId":"110","actif":"non","idTarif":"","codeZone":"",
 "gamme":"fauteuil-solo","nom":"F10","nb_place":1,"rotation":0}
```

| Champ | Signification |
|---|---|
| `nom` | Libellé du siège : rangée (lettre) suivie du numéro. Exemple : `F10` |
| `x`, `y` | Position dans une grille (unités arbitraires, environ 1 à 23 × 1 à 15 pour l'ICE de Blagnac) |
| `actif` | **`"oui"` = libre**, **`"non"` = pris**. Le code de la page bloque le clic quand c'est `≠ "oui"` |
| `color` | `#2f8cce` libre, `#ccc` pris (redondant avec `actif`) |
| `gamme` | `fauteuil-solo` ; le code de la page gère aussi `sofa` (siège double) |
| `nb_place` | 1, ou 2 pour un sofa |
| `rotation` | Orientation du siège, pour le dessin |
| `codeZone`, `idTarif` | Vides dans nos tests (zones tarifaires premium ?) |

La page déclare aussi `var sieges_handi = []` (sièges PMR, vide ici) et `var sieges_choisis = []`.

**Validation :** à l'ICE de Blagnac le 3/12 à 21h, l'API annonçait 2 % et le plan comptait **5 pris sur 224** (2,2 %). Ça concorde.

## Quelles salles sont numérotées ?

Une séance testée par salle :

| Cinéma | Numérotées | Placement libre |
|---|---|---|
| **CGR Blagnac** (P0692) | **SALLE ICE** (224 sièges) | Salles 01 à 07 et 09 à 15 (14 salles) |
| **CGR Brest Le Celtic** (P0151) | **SALLE ICE** (89 sièges) | Salles 01, 02, 03 (les autres non testées) |
| **CGR Bordeaux Le Français** (W3300) | **Salle 01** (76 sièges) | Les autres non testées |

**Conclusion :** dans beaucoup de CGR, **seules les salles premium (ICE) sont numérotées**. Les salles classiques sont en placement libre, et **il n'existe alors aucun plan de salle**, ni chez CGR ni ailleurs. Certains cinémas (Bordeaux Le Français) numérotent aussi des salles classiques.

**On ne peut pas savoir avant le POST** si une salle est numérotée : les pages de tarifs sont identiques. On le découvre à la réponse, puis on **met le résultat en cache par `(cinéma, ID de salle)`**, car il change rarement.

## Autres trouvailles

- **Taux aberrants** : une séance de Brest affichait `occupancy.rate = -35`. Il faut **borner à [0, 100]**.
- La « capacité » d'une salle en placement libre reste inconnue : il n'y a pas de plan, et l'ID de salle n'est pas une capacité. Pour ces salles, on n'affichera que le pourcentage, sans « N places libres ».

## Ce que ça change pour le produit

Le panneau de droite a **2 modes**, plus un repli :

1. **Salle numérotée** → **le vrai plan de salle** (SVG à partir de `x`, `y` et `actif`), avec « X libres / N ».
2. **Placement libre** → pas de plan, puisqu'il n'en existe pas. On affiche une **grande jauge de remplissage**, le badge `Placement libre` et l'état (OK / Presque complet / Complet).
3. **Erreur** (tunnel indisponible, format changé) → jauge, plus le bouton « Voir sur CGR » en pop-up.

Dans la liste de gauche, on peut ajouter un petit badge 🪑 « Numéroté » sur les séances en salle numérotée, une fois la salle connue grâce au cache.

## Garde-fous appliqués pendant le test

- Séances choisies **le lendemain** et **à moins de 5 % de remplissage**.
- **Aucun siège cliqué** ; les sessions ont été abandonnées (le panier expire tout seul).
- Taux de remplissage revérifiés après le test : inchangés.
- Environ 25 couples GET+POST au total, espacés de 2 s, pendant la cartographie des salles.

## Fichiers bruts (non versionnés)

Ils sont dans `research/`, ignoré par git parce qu'il contient des cookies de session :
- `research/tarifs-ice-577313.html` : la page des tarifs
- `research/plan-ice-577313.html` : la page du plan, avec `var seats`. **À utiliser comme fixture de test**, en en gardant seulement le tableau `seats`.
