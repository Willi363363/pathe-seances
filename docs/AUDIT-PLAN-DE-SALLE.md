# Audit : récupérer le plan de salle CGR

> ✅ **Testé le 2026-12-02 : la voie 1 fonctionne.** Résultats dans [RESULTAT-TEST-PLAN-DE-SALLE.md](RESULTAT-TEST-PLAN-DE-SALLE.md) : pas de blocage de siège, pas de captcha, plan = JSON `var seats` inline. Beaucoup de salles sont en **placement libre**, et n'ont donc pas de plan.

> Analyse du **2026-12-02**, faite en lecture seule : requêtes GET, lecture des bundles JS et des en-têtes HTTP. **Aucun formulaire soumis, aucun panier créé.**
> C'est la feature principale. Ce document liste **toutes** les voies possibles, ce qu'on a prouvé et ce qu'il reste à tester.

## TL;DR

| # | Voie | Verdict | Fiabilité | Effort |
|---|---|---|---|---|
| 1 | **Tunnel d'achat `achat.cgrcinemas.fr`** (le POST des tarifs mène à la page du plan) | 🟡 **Voie principale, 1 test manuel à faire** | Moyenne (HTML serveur, change rarement) | Moyen |
| 2 | **API de l'app mobile CGR** (iOS `id379252473`, Android) | 🟡 Prometteuse, non testée | Bonne si c'est du JSON | Moyen à élevé |
| 3 | Aperçu des sièges Webedia/BoxOffice (`seatpreview`) | 🔴 **Morte pour CGR** (prouvé) | – | – |
| 4 | Afficher le tunnel CGR dans une iframe | 🔴 **Bloqué** (`X-Frame-Options: SAMEORIGIN`) | – | – |
| 5 | Fenêtre pop-up vers le tunnel officiel | 🟢 Marche toujours | Totale | Faible |
| 6 | Plan **estimé** (capacité × taux de remplissage) | 🟢 Marche toujours | Approximative | Faible |

**Recommandation :** faire **le test manuel de la voie 1** (une étape, 10 minutes, détaillée plus bas), puis la voie 2 si la 1 coince. Les voies 5 et 6 servent de **filet de sécurité** dans l'interface : le panneau droit n'est **jamais vide**.

---

## Ce qu'on a prouvé

### Le taux de remplissage : règles exactes (Q4 résolue)
Elles sont tirées du bundle du site (`minOccupancyRate:85`, `maxOccupancyRate:100`) :
- `rate < 85` → `OK`
- `85 ≤ rate < 100` → `ALMOST_FULL` (« Presque complet »)
- `rate ≥ 100` → `SOLD_OUT`, et le site masque alors le lien d'achat

### Voie 3 : l'aperçu BoxOffice ne s'applique pas à CGR
Le site embarque bien un composant « Seat map preview » : une iframe `seatPreviewUrl` derrière un bouton « Check seats ». Il est activé par le feature flag `website-generator-showtime-preview-panel` et le réglage `showtimeClickBehavior === "DEDICATED_BUTTON"`.
Mais l'URL est construite **à partir du lien de billetterie** : la fonction ne réécrit que les chemins `/startticketing/…` → `/seatpreview/…` et `/launch/ticketing/…` → `/launch/seatpreview/…` (billetterie hébergée par BoxOffice). Les liens CGR sont du type `https://achat.cgrcinemas.fr/<cinema>/r/<id>`, donc la fonction **renvoie `null`**. Il n'y a pas d'aperçu pour CGR, et ce n'est pas une question de paramètre manquant.

### Voie 4 : l'iframe est impossible
`achat.cgrcinemas.fr` renvoie `X-Frame-Options: SAMEORIGIN`. On ne peut pas intégrer le tunnel officiel dans notre page.

### Le tunnel d'achat (voie 1) : ce qu'on sait sans rien soumettre
- `GET /<cinema>/r/<sessionId>` → `307` → `GET /<cinema>/reserver/F<film>/D<timestamp>/<VF|VO…>/<n>/` → page « Étape 2 : Sélection des places ».
- Le `GET` pose un cookie `cc_sess` (session PHP, 30 jours, `SameSite=Strict`).
- La page contient le formulaire `#ffselplace`, en `POST` vers la **même URL**, avec un champ `tarif[<idTarif>]` par tarif (0 à 9), plus la confiserie, les codes promo et les moyens de paiement.
- **reCAPTCHA v3** est chargé sur la page, mais il n'est appelé **que** pour valider un Cinéchèque (`action: 'cinecheque'`). Rien dans le HTML ne montre de captcha sur la validation des tarifs. **À confirmer** au test.
- Aucun code de plan de salle dans `global.js` ni dans la page : le plan est **rendu côté serveur à l'étape suivante**.
- `robots.txt` (pour Googlebot) interdit `/reserver`, `/mobile/*` et `/inter`. Ce n'est pas contraignant, mais à garder en tête.
- `/<cinema>/mobile/` → 302 vers l'accueil. Ce chemin existe, probablement utilisé par les webviews de l'app.
- Les CGU du tunnel autorisent explicitement **l'usage privé, non commercial et non cessible**. Elles interdisent la reproduction et l'exploitation. Ça cadre avec un outil perso.
- Un indice externe : sur Fnac Spectacles, les événements CGR proposent un « plan de salle » avec choix du siège ou « meilleure place automatique ». Le placement numéroté existe donc bien chez CGR.

---

## Voie 1 : tunnel d'achat (principale)

### Hypothèse
`POST /<cinema>/reserver/F…/D…/VF/<n>/` avec `tarif[<id>]=1` (et le cookie `cc_sess`) → page HTML du **plan de salle**, avec l'état de chaque siège. On lit cette page, puis on abandonne la session : rien n'est payé.

### Les 4 questions bloquantes (le test manuel y répond)
1. **Afficher le plan bloque-t-il un siège ?** Certains systèmes pré-attribuent la « meilleure place » dès la validation des tarifs et la verrouillent quelques minutes. **Si c'est le cas, on ne peut pas automatiser** : on retirerait des places à de vrais clients. On ne le fera pas.
2. **Y a-t-il un captcha** (reCAPTCHA v3 invisible) sur la validation des tarifs ? **Si oui, voie fermée** : on ne contourne pas de captcha.
3. **Format du plan** : du HTML statique (grille de `<div>`/`<td>` avec classes `libre`/`occupe`), un JSON inline, ou un appel XHR séparé ? Un **XHR JSON du plan** qu'on pourrait appeler directement sans POST de tarifs serait le meilleur cas.
4. **Toutes les salles sont-elles en placement numéroté ?** Si une salle est en placement libre, il n'y a pas de plan, et on bascule sur la voie 6 pour cette salle.

### 🧪 Test manuel à faire toi-même (10 minutes, dans ton navigateur)
1. Choisis une séance **peu remplie** (taux < 20 %) et **lointaine** (demain soir), pour ne gêner personne.
2. Ouvre DevTools → onglet **Network**, coche **Preserve log**.
3. Ouvre le lien d'achat de la séance. Mets **1 place, tarif normal**, puis valide.
4. Sur la page du plan, **ne clique aucun siège**. Exporte le **HAR** (clic droit, « Save all as HAR »), puis fais **Enregistrer sous** de la page HTML.
5. Regarde :
   - un siège est-il **déjà présélectionné** pour toi (question 1) ?
   - une requête `recaptcha`/`reload` est-elle partie au moment du POST (question 2) ?
   - un XHR renvoie-t-il du JSON de sièges (question 3) ?
6. **Ferme l'onglet** sans aller plus loin. Si le site propose « annuler », clique dessus.
7. Mets le HAR et le HTML dans `research/` (dossier ignoré par git, voir `.gitignore`). On écrira le parseur à partir de ça.

> Pourquoi manuel : soumettre un formulaire d'achat est une action réelle sur leur système. On vérifie d'abord à la main qu'elle n'a **aucun effet de bord** avant d'envisager de l'automatiser.

### Si le test est concluant (pas de blocage de siège, pas de captcha)
- Adaptateur `lib/cgr/seatmap/achat-html.ts` : `GET` du lien court (cookie), `GET` de la page des tarifs (on récupère l'`idTarif` du tarif plein), `POST tarif[id]=1`, parsing du plan, normalisation en `SeatMap`.
- **Une** session par requête de plan, cache de 2 min, **jamais** de polling en arrière-plan, et seulement à la demande (séance cliquée).
- Le parseur est testé sur la fixture HTML du test manuel.

---

## Voie 2 : API de l'app mobile

L'app CGR (iOS `id379252473`) vend des billets, donc elle affiche un plan. Les apps parlent souvent à une **API JSON** plus propre que le site, et ne passent pas forcément par le tunnel de tarifs.

**Méthode** (sur **ton** téléphone, ton compte) :
1. Installer **mitmproxy** sur le PC : `mitmweb`. Mettre le téléphone sur le même Wi-Fi avec le proxy, et installer le certificat mitm.
2. Ouvrir l'app, choisir une séance, aller jusqu'au plan **sans payer**.
3. Noter les hôtes et endpoints, et voir s'il y a un JSON de sièges. Vérifier s'il faut un token (anonyme ou compte), et **si le plan s'obtient sans réservation**.

**Obstacles probables :**
- **Certificate pinning** : sur Android récent, les certificats utilisateur ne sont pas acceptés par défaut. Ça demanderait de patcher l'APK ou un téléphone rooté. Hors de portée raisonnable : si c'est le cas, on abandonne la voie.
- L'app est peut-être juste une webview vers `achat.cgrcinemas.fr/<cinema>/mobile/…`. Ça reviendrait à la voie 1, mais avec peut-être une version plus simple de la page.
- Les CGU de l'app sont à relire.

---

## Voies 5 et 6 : le filet de sécurité (toujours dans l'interface)

Même si les voies 1 et 2 marchent, une séance peut échouer (timeout, format changé, salle en placement libre). Le panneau droit gère alors trois niveaux :

1. **Plan réel** (voie 1 ou 2), avec `source: "achat-html" | "mobile-api"`.
2. **Plan estimé** (voie 6), avec `source: "estimated"` :
   - la capacité vient du dernier segment de l'URL d'achat (`/156/`, **à confirmer** que c'est la capacité ; sinon on la mémorise depuis un plan réel déjà vu pour cette salle)
   - libres ≈ `capacité × (1 − rate/100)`
   - grille schématique, avec la mention « **Estimation** » bien visible
3. **Bouton « Voir le vrai plan sur CGR »** (voie 5) : ouvre le tunnel officiel dans une **pop-up**. L'iframe est interdite, la pop-up ne l'est pas.

Et toujours le badge `OK` / `Presque complet` / `COMPLET` dans la liste de gauche, calculé avec les règles officielles (85 / 100).

---

## Garde-fous (non négociables)

- ❌ Ne jamais **sélectionner** de siège ni **garder** une session ouverte. Si l'afficher bloque un siège, la voie est abandonnée.
- ❌ Ne jamais contourner de **captcha**, d'anti-bot ou de pinning agressif.
- ❌ Pas de polling ni de pré-chargement en masse des plans. Seulement la séance que l'utilisateur regarde, mise en cache 2 min.
- ✅ Usage privé uniquement : c'est exactement ce que les CGU du tunnel autorisent.

## Prochaine action

**Toi :** faire le test manuel de la voie 1 et déposer le HAR et le HTML dans `research/`. Ensuite on tranche, et on écrit l'adaptateur et le parseur.
