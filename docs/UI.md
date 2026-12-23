# UI / UX

## Principe

**Un seul écran**, injecté par l'extension sur `s.pathe.fr`. On ne navigue pas entre des pages, et changer de séance est instantané.

## Parcours

1. On clique sur l'icône de l'extension (ou Alt+Maj+P), ou sur « Voir les places » dans une page film de `www.pathe.fr`. L'écran s'ouvre directement, sans popup, sur le **dernier cinéma** (Odysseum au départ).
2. **Cinéma** : sélecteur avec recherche ; le dernier choisi est mémorisé.
3. **Film** : films ayant des séances, triés par prochaine séance, avec recherche. Un film choisi qui ne passe pas dans le cinéma est signalé, il n'est pas remplacé en silence.
4. **Jour** : onglets Aujourd'hui, Demain, puis les jours suivants (d'après `shows[slug].days`).
5. **Gauche** : la liste des séances, avec leur jauge. **Droite** : le plan de la séance sélectionnée, par défaut la prochaine séance non complète. Une fois choisie, elle reste affichée même si elle se remplit.
6. Clic ou ↑/↓ sur une séance : seul le panneau droit change.
7. Le bouton **« Réserver cette séance »** ferme notre panneau et laisse la page officielle Pathé, sur la bonne séance.

## Wireframe

```
┌──────────────────────────────────────────────────────────────────────┐
│ Pathé Séances  [Odysseum ▼]  [Violent Night 2 ▼]                      │
│                [Mer 2] [Jeu 3] [Ven 4] [Sam 5] …          [✕ Fermer] │
├────────────────────────────┬─────────────────────────────────────────┤
│ SÉANCES        VF VOST IMAX│  22:15 · Salle 16 · VF · Confort        │
│                            │  ───────────── ÉCRAN ─────────────      │
│  17:30 Salle 16 · VF       │   A ○○○○○○○○○○○○○○●●○                   │
│        ▓▓▓▓▓▓▓▓░ 89%       │   B ○○  ○○○○○○○○○○○○                    │
│  19:50 Salle 9 · VF        │   …                                     │
│        █████████ COMPLET   │   H ♿♿○○○○○○○○○○♿♿                     │
│ ▶22:15 Salle 16 · VF       │                                         │
│        ░░░░░░░░░ 1%        │   ○ libre  ● pris  ♿ PMR                 │
│                            │   141 places libres / 143               │
│                            │   Mis à jour il y a 30 s  [↻]           │
│                            │        [ Réserver cette séance → ]      │
└────────────────────────────┴─────────────────────────────────────────┘
```

## Liste des séances (gauche)

- Heure en gros, salle, badges (VF/VOST, IMAX, 4DX, PMR, Confort).
- Une **jauge** `occupés / capacité`, alimentée par `/seating`. Couleurs : vert < 50 %, orange 50–85 %, rouge > 85 %, **COMPLET** quand il reste 0 place libre.
- Tant que la jauge n'est pas chargée : squelette, ou « … ».
- Séances passées masquées (« Séances passées (3) » repliable). Une séance est passée à la **fin des ventes** (`reservabilityEnd`), donc souvent un peu après son début.
- Filtres rapides : VF, VOST, IMAX, 4DX. VF et VOST se combinent en « ou », version et format en « et ». Seuls les filtres utiles ce jour-là s'affichent.
- Un `status` autre que `available` est affiché tel quel, en orange : on ne connaît pas encore ces valeurs (Q1).

## Plan de salle (droite)

- Une grille `rowCount × colCount` dessinée en SVG ; les cases vides sont les allées. L'écran est en bas et la rangée d'indice 0 en haut. **À vérifier sur le vrai site** (Q8) : le wireframe ci-dessus le montre en haut. Ça se change avec la constante `SCREEN` de `src/ui/SeatMap.tsx`.
- États : libre (contour), pris (plein avec ×), PMR ♿, accompagnateur (A), autre type de siège (★, type brut dans l'infobulle). Ils sont distincts **par la forme**, pas seulement par la couleur.
- Total des places libres, dont les places PMR, heure de mise à jour et bouton ↻.
- Rafraîchissement automatique toutes les 2 min, seulement si l'onglet est visible.
- **Pas de sélection de siège** : on ne réserve pas dans notre interface.

## États

| État | Affichage |
|---|---|
| Chargement | Squelettes |
| Aucune séance ce jour | Message, avec un lien vers le prochain jour qui a des séances |
| Erreur `www` | Bandeau « Programme Pathé indisponible » et bouton Réessayer |
| 401 sur le plan | On renouvelle le jeton une fois, puis on réessaie |
| 403 ou 429 | « Pathé limite les requêtes, réessaie dans quelques minutes ». Pause de 5 min, commune à tous les onglets, puis bouton Réessayer. **Pas de nouvel essai automatique** |
| Format inattendu | « Pathé a changé le format de ses réponses », avec les champs en cause |
| Aucune page à ouvrir | Une page de l'extension explique pourquoi |
| Séance complète | Badge COMPLET, plan entièrement « pris » |
