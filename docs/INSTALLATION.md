# Installer

L'extension n'est dans aucun magasin. Il faut d'abord la construire, avec [Node.js](https://nodejs.org) 22 ou plus :

```bash
npm install
npm run build:all
```

| Appareil | Méthode | Vérifié |
|---|---|---|
| Chrome (ordinateur) | [Dossier](#chrome-edge-opera-brave) | Sur le vrai site |
| Edge, Opera GX | [Dossier](#chrome-edge-opera-brave) | Tests automatiques |
| Firefox (ordinateur) | [Module temporaire](#firefox-sur-ordinateur) | Sur le vrai site (affichage) et tests automatiques |
| Firefox (Android) | [Fichier signé](#firefox-sur-android) | Écran étroit testé, pas sur un vrai téléphone |
| iPhone, iPad | [Script](#iphone-et-ipad) | Moteur de Safari testé, pas sur un vrai iPhone |

## Chrome, Edge, Opera, Brave

1. Ouvre `chrome://extensions` (`edge://extensions`, `opera://extensions`).
2. Active le **mode développeur**.
3. Clique sur **Charger l'extension non empaquetée** et choisis le dossier `.output/chrome-mv3`.

Après une mise à jour : refais `npm run build`, puis clique sur ↻ sur la carte de l'extension.

## Firefox sur ordinateur

1. Ouvre `about:debugging#/runtime/this-firefox`.
2. Clique sur **Charger un module complémentaire temporaire** et choisis `.output/firefox-mv3/manifest.json`.

Firefox retire l'extension à chaque redémarrage, car elle n'est pas signée. Pour la garder, il faut la faire signer, comme pour Android.

## Firefox sur Android

Firefox n'accepte sur téléphone que des extensions signées par Mozilla. La signature est gratuite et peut rester **non répertoriée** : personne ne la voit dans le magasin.

1. Crée un compte sur [addons.mozilla.org](https://addons.mozilla.org/developers/) et des clés d'API.
2. `npx web-ext sign --source-dir .output/firefox-mv3 --channel unlisted --api-key … --api-secret …`
3. Copie le fichier `.xpi` obtenu sur le téléphone.
4. Dans Firefox : **Paramètres → À propos de Firefox**, touche le logo cinq fois, puis **Paramètres → Installer une extension depuis un fichier**.

## iPhone et iPad

1. Installe l'application gratuite [Userscripts](https://apps.apple.com/app/userscripts/id1463298887).
2. Dans **Réglages → Apps → Safari → Extensions**, active Userscripts et autorise-la sur `pathe.fr`.
3. Ouvre l'application et choisis un dossier pour les scripts, par exemple dans iCloud Drive.
4. Mets `.output/userscript/pathe-seances.user.js` dans ce dossier.
5. Ouvre une page film de [pathe.fr](https://www.pathe.fr) dans Safari : le bouton « Voir les places » apparaît en bas à droite.

Le même script marche avec Violentmonkey ou Tampermonkey.
