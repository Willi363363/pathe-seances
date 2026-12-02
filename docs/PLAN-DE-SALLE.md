# Plan de salle : le point dur

> **Mise à jour 2026-12-02 : l'audit complet est dans [AUDIT-PLAN-DE-SALLE.md](AUDIT-PLAN-DE-SALLE.md).** Piste A éliminée (seatpreview non applicable à CGR), iframe bloquée (X-Frame-Options), piste C **testée et validée** : voir [RESULTAT-TEST-PLAN-DE-SALLE.md](RESULTAT-TEST-PLAN-DE-SALLE.md).

**Décision :** le plan de salle siège par siège est **obligatoire dès la v1**. C'est le panneau de droite.

**Problème :** l'API publique du site (`schedule`) ne donne qu'un **pourcentage de remplissage**. Le plan de salle n'existe que dans le tunnel d'achat `achat.cgrcinemas.fr`, **après** l'étape de choix des tarifs.

D'où la **phase 0 (spike)** du [PLAN.md](PLAN.md). Elle doit trouver une source fiable du plan **avant** qu'on écrive l'interface.

## Ce qu'on sait déjà

1. `https://achat.cgrcinemas.fr/<cinema>/r/<sessionId>` redirige vers `/<cinema>/reserver/F…/D…/VF/<n>/`.
2. Cette page, « Étape 2 : Sélection des places », est un formulaire HTML avec un champ `tarif[<id>]` par tarif (9 places max chacun), plus la confiserie et les moyens de paiement.
3. Le **plan de salle n'est pas dans cette page**. Il apparaît sans doute après la soumission du formulaire (POST avec au moins 1 place).
4. Le bundle du site principal contient des routes BoxOffice `seatpreview` et `launch/seatpreview`, une fonction d'« aperçu des sièges » propre à BoxOffice. `www.cgrcinemas.fr/launch/seatpreview` renvoie une 404 sans paramètres. CGR utilise le provider de billetterie `"default"`, donc cette fonction n'est peut-être pas branchée.

## Pistes à explorer, dans l'ordre

### Piste A : l'aperçu des sièges BoxOffice (`seatpreview`)
- Lire le chunk JS de `app-*.js` autour de `seatpreview` pour trouver les paramètres attendus (showtimeId ? theaterId ?).
- Vérifier s'il existe un endpoint `api/gatsby-source-boxofficeapi/…seat…` ou un appel `app.boxoffice.com`.
- ✅ Si ça marche, c'est la **piste idéale** : lecture seule, JSON, même famille que `schedule`.

### Piste B : l'application mobile CGR
- L'app iOS et Android affiche probablement un plan de salle. Elle passe peut-être par une API JSON plus propre.
- Méthode : proxy HTTPS (mitmproxy) sur **ton propre téléphone**, pour observer les appels quand tu ouvres une séance.
- ⚠️ Possible certificate pinning. Les CGU de l'app sont à relire.

### Piste C : le tunnel `achat.cgrcinemas.fr`
- Observer, **à la main dans un navigateur**, ce qui se passe après la soumission des tarifs : URL de la page plan, requêtes XHR (JSON des sièges ?), format.
- **Questions critiques :**
  - Le fait d'afficher le plan **bloque-t-il des sièges** ou crée-t-il un panier ? Si oui, **la piste est éliminée** : on ne doit jamais retirer des places à de vrais clients.
  - Y a-t-il un endpoint de plan qu'on peut appeler **sans** soumettre de panier, par exemple un JSON des sièges par séance chargé par la page ?
  - Faut-il une session ou des cookies ? Un captcha (le bundle cite reCAPTCHA et Cloudflare Turnstile) ? **S'il y a un captcha, la piste est éliminée** : on ne le contourne pas.

### Piste D : repli si A, B et C échouent
- Garder la **même interface**, mais remplir le panneau droit avec un **plan schématique** : une grille générée avec le taux de remplissage et la capacité (si `156` est bien la capacité), clairement marquée « estimation ».
- Plus un bouton « Voir le vrai plan sur CGR » qui ouvre le lien d'achat.
- Il faudra en reparler : c'est une **dégradation** de l'exigence de départ.

## Critères de réussite de la phase 0

- [ ] Une source qui renvoie, pour **une séance**, la liste des sièges avec leur position (rang/colonne ou x/y) et leur état (libre, occupé, PMR, indisponible)
- [ ] Obtenue **sans** créer de panier, **sans** bloquer de sièges et **sans** captcha
- [ ] Reproductible en `curl` depuis un serveur
- [ ] Format documenté ici, avec un exemple de réponse anonymisé
- [ ] Temps de réponse et limites notés (combien d'appels sont raisonnables)

## Modèle de données cible

Le spike devra produire un mapping vers ce format :

```ts
type SeatState = "free" | "taken" | "wheelchair" | "unavailable";
interface Seat { id: string; row: string; col: number; x: number; y: number; state: SeatState; }
interface SeatMap {
  showtimeId: string;
  screenName: string;
  capacity: number;
  free: number;
  seats: Seat[];
  fetchedAt: string; // ISO
  source: "boxoffice-seatpreview" | "mobile-api" | "achat-html" | "estimated";
}
```
