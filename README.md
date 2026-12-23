# Pathé Séances

Trouver des places **côte à côte** au cinéma, sans ouvrir chaque séance une par une.

On choisit un film, un cinéma et un nombre de places. L'extension regarde toutes les séances et dit lesquelles conviennent, où sont les places, et lesquelles prendre.

![Les séances à gauche, le plan de la salle à droite](docs/captures/ecran.png)

<p>
  <img src="docs/captures/telephone-liste.png" width="260" alt="La liste des séances sur téléphone" />
  <img src="docs/captures/telephone-plan.png" width="260" alt="Le plan de la salle sur téléphone" />
</p>

*Images faites avec des données inventées.*

## Ce qu'elle fait

- **Places côte à côte**, de 1 à 6 : chaque séance dit s'il y en a assez, et si elles sont bien placées.
- **Tous les jours d'un coup** : 87 séances sur deux semaines vérifiées en 32 secondes.
- **Plan de la salle en direct**, avec les places conseillées. Il se met à jour tout seul.
- **Tous les cinémas Pathé** de France au choix. Vérifié en détail à Odysseum (Montpellier), et plus rapidement à la Comédie (Montpellier), à Massy, au Palace et à La Villette (Paris).
- **Réservation sur le site officiel** : un bouton ouvre la bonne séance. L'extension ne réserve et n'achète jamais rien.

## Installer

| Appareil | Navigateurs |
|---|---|
| Ordinateur | Chrome, Edge, Opera, Brave, Firefox |
| Android | Firefox |
| iPhone et iPad | Safari, avec l'application gratuite Userscripts |

Marche à suivre pour chacun : **[docs/INSTALLATION.md](docs/INSTALLATION.md)**.

## Utiliser

- Clique sur **« Voir les places »**, en bas à droite d'une page film de [pathe.fr](https://www.pathe.fr). Sur ordinateur, l'icône de l'extension ou **Alt+Maj+P** marchent aussi, depuis n'importe quelle page.
- **↑ / ↓** changent de séance, **Échap** revient en arrière puis ferme.

| Message | Que faire |
|---|---|
| « Pathé limite les requêtes » | L'extension s'arrête 5 minutes, puis « Réessayer » se réactive. C'est voulu. |
| « Pathé a changé le format de ses réponses » | L'extension est à mettre à jour. |
| L'icône n'arrive pas à ouvrir l'écran | Ouvre une réservation sur pathe.fr, puis clique sur l'icône depuis cette page. |

## Développer

Il faut [Node.js](https://nodejs.org) 22 ou plus, puis `npm install`.

| Commande | Effet |
|---|---|
| `npm run dev` / `dev:firefox` | Navigateur de test, rechargé à chaque modification. **Appelle le vrai Pathé** |
| `npm run build:all` | Extension Chrome, extension Firefox et script pour iPhone, dans `.output/` |
| `npm test` | Tests rapides |
| `npm run test:e2e` | Tests dans de vrais navigateurs, sur un faux Pathé |
| `npm run typecheck` · `npm run format` | Types · mise en forme |

| Document | Contenu |
|---|---|
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Découpage du code, appels à Pathé, cache |
| [UI](docs/UI.md) | Règles de l'écran, sur ordinateur et téléphone |
| [API-PATHE](docs/API-PATHE.md) | Les API de Pathé, telles qu'observées |
| [TESTS](docs/TESTS.md) | Tests automatiques et vérification sur le vrai site |
| [DECISIONS](docs/DECISIONS.md) · [PLAN](docs/PLAN.md) | Pourquoi c'est fait ainsi · ce qui reste |
| [LEGAL](docs/LEGAL.md) | Conditions d'utilisation de Pathé, et règles qu'on s'impose |

## Pourquoi pas un site internet

Le plan des salles n'est lisible que depuis un navigateur ouvert sur le site de Pathé, et ses conditions interdisent de reprendre son contenu sur un autre site. Une extension tourne chez toi, à ta demande, pour ton usage.

## Avertissement

Projet personnel, **non affilié à Pathé**. Il s'appuie sur des API non documentées, qui peuvent changer sans prévenir.

## Licence

[MIT](LICENSE)
