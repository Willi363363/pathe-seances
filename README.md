# cgr-seances

> Une interface simple pour consulter les séances des cinémas CGR et voir **tout de suite** les places disponibles. On choisit un film et un cinéma ; les séances s'affichent à gauche, le plan de salle à droite.

**Statut : planification. Aucun code pour l'instant.** Tout le contexte est dans `docs/`.

## Pourquoi

Sur cgrcinemas.fr, savoir s'il reste de la place à une séance demande plusieurs pages et plusieurs clics. Ici, l'objectif est d'avoir **une seule page** :

```
┌──────────────────────────────────────────────────────────────┐
│ [ Film ▼ ]   [ Cinéma ▼ ]   [ Aujourd'hui | Demain | … ]     │
├───────────────────────┬──────────────────────────────────────┤
│ 10:45  ICE 3D  VF  ██░ │              ÉCRAN                   │
│ 11:15  Salle 5 VF  ░░░ │   ○ ○ ○ ● ● ○ ○ ○ ○ ○                │
│▶14:10  Salle 2 VF  █░░ │   ○ ○ ● ● ● ● ○ ○ ○ ○                │
│ 16:30  Salle 2 VOST ███│   ○ ○ ○ ○ ○ ○ ○ ○ ♿ ♿                │
│ 20:00  ICE  COMPLET    │   Libres : 112 / 156     [Réserver →] │
└───────────────────────┴──────────────────────────────────────┘
```

## Documentation

| Fichier | Contenu |
|---|---|
| [docs/PLAN.md](docs/PLAN.md) | Feuille de route par phases, avec les critères de fin |
| [docs/API-CGR.md](docs/API-CGR.md) | Les endpoints internes de cgrcinemas.fr trouvés en analysant le site |
| [docs/RESULTAT-TEST-PLAN-DE-SALLE.md](docs/RESULTAT-TEST-PLAN-DE-SALLE.md) | ✅ **Le plan de salle est récupérable** : flux testé, format des sièges, salles numérotées ou non |
| [docs/AUDIT-PLAN-DE-SALLE.md](docs/AUDIT-PLAN-DE-SALLE.md) | **Audit complet : toutes les voies pour obtenir le plan de salle** |
| [docs/PLAN-DE-SALLE.md](docs/PLAN-DE-SALLE.md) | Le point dur : comment obtenir le plan de salle (pistes et risques) |
| [docs/UI.md](docs/UI.md) | Parcours, écran unique, états d'interface |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Stack, découpage, contrats, cache |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Décisions prises et questions encore ouvertes |
| [docs/LEGAL.md](docs/LEGAL.md) | CGU, robots.txt, règles d'usage qu'on s'impose |

## Stack prévue

Next.js (App Router) avec TypeScript et Tailwind. Les routes API de Next servent de **proxy avec cache** vers les endpoints CGR, parce que ces endpoints n'envoient pas d'en-têtes CORS.

## Avertissement

Projet personnel, **non affilié à CGR Cinémas** ni à Webedia. Il utilise des endpoints non documentés qui peuvent changer sans préavis. L'achat se fait toujours sur le site officiel. Voir [docs/LEGAL.md](docs/LEGAL.md).
