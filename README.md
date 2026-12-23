# pathe-seances

> Une **extension de navigateur** pour Pathé : on choisit un film et un cinéma, les séances s'affichent à gauche, et le **plan de salle en direct** à droite. On change de séance en un clic, et on voit tout de suite les places libres ou si c'est complet.
> Cinéma visé en priorité : **Pathé Odysseum (Montpellier)**.

**Statut : v0.1, extension codée et testée sur un faux serveur Pathé, dans Chromium et Firefox. Elle n'a pas encore tourné sur le vrai site.** Avant de t'y fier, fais la [vérification sur le vrai site](docs/TESTS.md#vérification-sur-le-vrai-site) (5 minutes).

![L'écran, avec des données de test](docs/captures/ecran.png)

*Capture faite avec des données inventées.*

## Installer

Il faut [Node.js](https://nodejs.org) 22 ou plus.

```bash
npm install
```

**Chrome, Edge ou Brave**

```bash
npm run build
```

1. Ouvre `chrome://extensions` et active le **mode développeur**.
2. « Charger l'extension non empaquetée », puis choisis le dossier `.output/chrome-mv3`.

**Firefox** (140 ou plus)

```bash
npm run build:firefox
```

1. Ouvre `about:debugging#/runtime/this-firefox`.
2. « Charger un module complémentaire temporaire », puis choisis `.output/firefox-mv3/manifest.json`.

Firefox retire l'extension à chaque redémarrage, car elle n'est pas signée par Mozilla.

## Utiliser

- **Icône de l'extension**, ou **Alt+Maj+P** : ouvre l'écran sur ton dernier cinéma (Odysseum au départ) et ton dernier film. Sur une page `s.pathe.fr`, l'écran s'ouvre et se ferme sur place.
- **« Voir les places »** : bouton ajouté en bas à droite des pages film de `www.pathe.fr`.
- **↑ / ↓** changent de séance, **Échap** ferme l'écran.
- **« Réserver cette séance »** te rend la page officielle Pathé, sur la bonne séance.

| Problème | Que faire |
|---|---|
| « Pathé limite les requêtes » | L'extension s'arrête 5 minutes, puis « Réessayer » se réactive. C'est voulu. |
| L'icône n'arrive jamais à ouvrir l'écran | Ouvre toi-même une réservation sur pathe.fr, puis clique sur l'icône depuis cette page. |
| « Pathé a changé le format de ses réponses » | Le détail technique dit quel champ a changé : à corriger dans `src/lib/pathe/schemas.ts`. |

## Développer

| Commande | Effet |
|---|---|
| `npm run dev` / `dev:firefox` | Navigateur de test, rechargé à chaque modification. **Appelle le vrai Pathé** |
| `npm test` | Tests unitaires et tests de l'écran |
| `npm run test:e2e` | Builds, puis tests dans de vrais navigateurs, sur un faux Pathé |
| `npm run typecheck` | Vérification des types |
| `npm run lint:firefox` | Validateur officiel de Mozilla |
| `npm run format` | Mise en forme (Prettier) |

Détails dans [docs/TESTS.md](docs/TESTS.md).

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
| [docs/TESTS.md](docs/TESTS.md) | Tests automatiques, et **vérification à faire sur le vrai site** |
| [docs/UI.md](docs/UI.md) | Écran unique, états, interactions |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Décisions et questions ouvertes |
| [docs/LEGAL.md](docs/LEGAL.md) | CGU Pathé, robots.txt, garde-fous |

## Avertissement

Projet personnel, **non affilié à Pathé**. Il utilise des endpoints non documentés qui peuvent changer sans préavis. L'achat se fait toujours sur pathe.fr. Voir [docs/LEGAL.md](docs/LEGAL.md).
