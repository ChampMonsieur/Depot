# Dépôt Champ Monsieur

Application web (installable sur téléphone) du dépôt Champ Monsieur : catalogue du matériel,
brouette, réservations par chantier, apports et déplacements, comptes validés par l'administrateur.

Elle reprend l'artefact Claude « Dépôt Champ Monsieur », branché sur Firebase :
connexion par e-mail et mot de passe (ou Google), base de données Firestore.

## Organisation

| Dossier / fichier | Rôle |
|---|---|
| `source/artefact.html` | copie exacte de l'artefact Claude, **à ne pas modifier à la main** |
| `web/app-shell.js` | raccordement à Firebase et écrans de connexion |
| `web/firebase-config.js` | configuration du projet Firebase `champmonsieur` |
| `web/` | icônes, manifeste et service worker (application installable) |
| `tools/build.py` | construit le site dans `docs/` : copie l'artefact et applique les adaptations |
| `docs/` | le site prêt à mettre en ligne (généré, ne pas modifier à la main) |
| `firestore.rules` | règles de sécurité de la base, à coller dans la console Firebase |

## Reprendre une nouvelle version de l'artefact

1. Remplacer `source/artefact.html` par la nouvelle version.
2. `python3 tools/build.py` : si une adaptation ne s'applique plus, le script dit laquelle.
3. Publier le dossier `docs/`.

## Premier compte

Le premier compte qui ouvre le dépôt en devient l'administrateur (document `meta/owner`).
Ensuite, chaque collègue crée son compte, confirme son e-mail, remplit sa fiche
et attend que l'administrateur le valide dans « Comptes ».

## Essais en local

```
cd tools/node && npm install          # Firebase SDK, outils Firebase, émulateurs
npx firebase emulators:start --only auth,firestore --project demo-depot   # depuis la racine
cd docs && python3 -m http.server 5055
# ouvrir http://localhost:5055/?emu  (base factice, jamais le vrai projet)
```
