# UI / UX

## Principe

**Un seul écran.** Pas de navigation entre pages, et le changement de séance est instantané.

## Parcours

1. On arrive sur la page. Le **dernier cinéma choisi** est mémorisé (localStorage) ; sinon on le choisit (recherche par ville, puis géolocalisation en option).
2. On choisit un **film** : liste des films programmés dans ce cinéma, triée par prochaine séance, avec recherche.
   - Variante : choisir le film d'abord, puis le cinéma parmi ceux qui le passent (`participatingTheaters`).
3. On choisit un **jour** : onglets Aujourd'hui, Demain, puis les jours suivants (selon `showtimesDates`).
4. **Gauche** : la liste des séances. **Droite** : le plan de salle de la séance sélectionnée, par défaut la prochaine séance non expirée et non complète.
5. Changer de séance avec un clic, ou ↑/↓ au clavier, recharge seulement le panneau droit.
6. Le bouton **« Réserver sur CGR → »** ouvre le lien d'achat officiel.

## Wireframe (desktop)

```
┌────────────────────────────────────────────────────────────────────┐
│ CGR Séances   [Cinéma: CGR Blagnac ▼]  [Film: Billie… ▼]          │
│               [Mer 2] [Jeu 3] [Ven 4] [Sam 5] …                    │
├──────────────────────────┬─────────────────────────────────────────┤
│ SÉANCES                  │  14:10 · Salle 02 · VF                  │
│                          │  ─────────── ÉCRAN ───────────          │
│  10:45 ICE · 3D · VF     │   A ○○○○○○○○○○○○                        │
│        ▓░░░░░░░░ 0%      │   B ○○○●●○○○○○○○                        │
│  11:15 Salle 5 · VF      │   C ○○●●●●○○○○○○                        │
│        ░░░░░░░░░ 0%      │   …                                     │
│ ▶14:10 Salle 2 · VF      │   ○ libre  ● pris  ♿ PMR  × indispo     │
│        ▓░░░░░░░░ 4%      │                                         │
│  20:00 ICE · VF          │   150 places libres / 156               │
│        █████████ COMPLET │   Mis à jour il y a 2 min  [↻]          │
│                          │            [ Réserver sur CGR → ]       │
└──────────────────────────┴─────────────────────────────────────────┘
```

## Liste des séances (gauche)

Chaque ligne affiche :
- l'**heure** en gros
- la **salle**
- des **badges** : VF/VOST, 3D, ICE, Atmos, PMR, AD
- une **mini-jauge** de remplissage avec un code couleur : vert < 50 %, orange 50–85 %, rouge > 85 %
- **COMPLET** quand la séance est pleine : ligne grisée, mais toujours cliquable pour voir le plan
- les séances **passées** sont masquées, ou repliées dans un « Séances passées (3) »

Filtres rapides en haut de la liste : `VF` `VOST` `3D` `ICE`.

## Plan de salle (droite)

> ⚠️ Deux modes (voir RESULTAT-TEST-PLAN-DE-SALLE.md) : **salle numérotée** → vrai plan ; **placement libre** (la majorité des salles classiques) → pas de plan possible, on affiche une grande jauge, le badge « Placement libre » et l'état OK / Presque complet / Complet.

- L'écran est représenté en haut, avec les rangées étiquetées.
- Couleurs : libre, pris, PMR, indisponible. Une légende est affichée, et le contraste respecte l'accessibilité (pas uniquement la couleur : des formes ○ ● ♿ ×).
- Le total des places libres est affiché, avec l'heure de mise à jour et un bouton pour rafraîchir.
- Rafraîchissement automatique toutes les 2 minutes tant que l'onglet est visible.
- Pas de sélection de siège : on ne réserve pas ici.

## États

| État | Affichage |
|---|---|
| Chargement | Squelettes (liste et grille) |
| Aucune séance ce jour | « Pas de séance pour ce film ce jour-là », avec un lien vers le prochain jour qui en a |
| Erreur API CGR | Bandeau « Données CGR indisponibles », bouton réessayer, données en cache si on en a |
| Plan indisponible pour cette séance | Jauge % plus le bouton « Voir sur CGR » |
| Séance complète | Badge COMPLET, plan entièrement « pris » |

## Mobile

Sous 768 px, la liste passe en haut, en ruban horizontal de séances défilable, et le plan s'affiche en dessous.
