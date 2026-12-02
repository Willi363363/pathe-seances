# pathe-seances

> Une **extension de navigateur** pour Pathé : on choisit un film et un cinéma, les séances s'affichent à gauche, et le **plan de salle en direct** à droite. On change de séance en un clic, et on voit tout de suite les places libres ou si c'est complet.
> Cinéma visé en priorité : **Pathé Odysseum (Montpellier)**.

**Statut : planification. Aucun code pour l'instant.** Tout le contexte est dans `docs/`.

## Pourquoi

Sur pathe.fr, pour savoir combien de places il reste à une séance, il faut ouvrir la réservation séance par séance. Ici, on veut **un seul écran** :

```
┌───────────────────────────────────────────────────────────────┐
│ [ Odysseum ▼ ]  [ Film ▼ ]   [ Mer 2 | Jeu 3 | Ven 4 | … ]     │
├────────────────────────┬──────────────────────────────────────┤
│ 19:30  Salle 9   VF 92%│               ÉCRAN                  │
│▶22:15  Salle 16  VF  1%│   ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ● ● ○  │
│ 21:15  IMAX  VOST  60% │   ○ ○     ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○    │
│ 20:00  4DX   VF COMPLET│   ♿ ♿ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ♿ ♿      │
│                        │   141 libres / 143   [Réserver →]    │
└────────────────────────┴──────────────────────────────────────┘
```

## Pourquoi une extension et pas un site

- Le plan de salle vient de `s.pathe.fr`, qui est protégé par **Akamai Bot Manager** : un serveur reçoit **403**. Son `robots.txt` contient en plus `Disallow: /`.
- Dans **ton** navigateur, sur `s.pathe.fr`, le plan se charge normalement. Une extension s'exécute exactement là.
- Les CGU Pathé autorisent l'usage **personnel et privé**, et interdisent d'intégrer le contenu dans un site tiers. Une extension perso respecte ces deux règles.

## Documentation

| Fichier | Contenu |
|---|---|
| [docs/API-PATHE.md](docs/API-PATHE.md) | **Les API Pathé testées** : cinémas, séances, jeton, plan de salle |
| [docs/PLAN.md](docs/PLAN.md) | Feuille de route par phases |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Extension MV3 : découpage, flux, cache |
| [docs/UI.md](docs/UI.md) | Écran unique, états, interactions |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Décisions et questions ouvertes |
| [docs/LEGAL.md](docs/LEGAL.md) | CGU Pathé, robots.txt, garde-fous |

## Avertissement

Projet personnel, **non affilié à Pathé**. Il utilise des endpoints non documentés qui peuvent changer sans préavis. L'achat se fait toujours sur pathe.fr. Voir [docs/LEGAL.md](docs/LEGAL.md).
