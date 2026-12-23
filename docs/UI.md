# Interface

## Principe

Une seule question : **où y a-t-il N places côte à côte, et quand ?** Tout l'écran y répond, sans changer de page.

![L'écran](captures/ecran.png)

## Parcours

1. **« Voir les places »** sur une page film, ou l'icône. L'écran s'ouvre sur le dernier cinéma et le dernier nombre de places.
2. **Combien de places côte à côte**, de 1 à 6. Changer ce nombre ne redemande rien à Pathé.
3. **Un jour, ou « Tous les jours »**. Chaque jour vérifié affiche combien de séances conviennent.
4. **La liste** répond pour chaque séance. La première qui convient est déjà ouverte.
5. **Le plan** montre les places conseillées, en jaune.
6. **« Réserver cette séance »** rend la page officielle, sur la bonne séance.

## La liste

| Réponse | Sens |
|---|---|
| **✓ 2 côte à côte** · bien placées, en vert | Au centre, ni trop près ni tout au fond |
| **✓ 2 côte à côte** · plutôt devant, tout devant, sur le côté, tout au fond, en blanc | Il y en a, mais ce ne sont pas les meilleures |
| **Places séparées**, en orange | Il reste des places, jamais assez l'une à côté de l'autre |
| **COMPLET**, en rouge | Plus rien, ou ventes fermées par Pathé |

- La barre montre la part de la salle encore **libre**.
- Filtres : Bien placées, VF, VOST, IMAX, 4DX, Dès 18 h. Sauf le premier, ils n'apparaissent que s'ils séparent vraiment les séances affichées.
- « Tous les jours » ne montre que les séances qui conviennent. La recherche affiche son avancement et peut s'arrêter.
- Une séance est passée à la **fin des ventes**, donc souvent un peu après son début. Les séances passées sont repliées.
- Le badge PMR n'apparaît que s'il distingue des séances : Pathé le met presque partout.

![Tous les jours d'un coup](captures/tous-les-jours.png)

## Le plan

- L'écran est en bas, comme sur la page officielle.
- L'état d'un siège se lit à sa **forme**, pas seulement à sa couleur : coche, contour, petit rond pointillé (trop isolé), croix.
- Les places d'un même canapé sont reliées entre elles.
- Mise à jour toutes les 2 min si l'onglet est visible.
- Aucun siège n'est cliquable : on ne réserve pas ici.

## Téléphone

Sous 840 px de large, la liste occupe tout l'écran et le plan s'ouvre par-dessus. Le bouton **Retour** du téléphone revient à la liste.

## Règles suivies

- **WCAG 2.2, niveau AA** : textes contrastés à 4,5:1, jamais la couleur seule, tout au clavier, annonces pour les lecteurs d'écran, pas de défilement horizontal.
- **Au doigt** : cibles de 44 px au moins, champs en 16 px pour que l'iPhone ne zoome pas.
- **Rien ne saute** : une séance choisie le reste, même si elle se remplit.
- **Attente** : un squelette, puis un avancement et un bouton « Arrêter » au-delà de 10 s.
- **Une impasse propose toujours une suite** : un autre jour, une place de moins, toutes les places.
- La question du nombre de places vient en premier, comme le conseille [l'étude de Baymard sur la billetterie](https://baymard.com/research-articles/event-ticketing-ux-research-launch).

## Erreurs

| État | Affichage |
|---|---|
| Pas de réponse, ou erreur de Pathé | Un bandeau dit ce qui manque, avec « Réessayer » |
| 401 sur le plan | On renouvelle le jeton une fois, sans rien montrer |
| 403 ou 429 | « Pathé limite les requêtes », avec l'heure de reprise. **Pas de nouvel essai automatique** |
| Format inattendu | « Pathé a changé le format de ses réponses », avec les champs en cause |
| Aucune page à ouvrir | Une page de l'extension explique pourquoi |
