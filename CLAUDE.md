# Dépôt Champ Monsieur — instructions pour Claude Code

Application web installable du dépôt Champ Monsieur (S. Facchinetti SA), en ligne sur
https://champmonsieur.github.io/Depot/ (GitHub Pages, branche `main`, dossier `docs/`).
Base et connexion : projet Firebase `champmonsieur` (Firestore + Authentication).
Le propriétaire parle français : réponds en français, simplement (ce n'est pas un développeur).

## Source de vérité : l'artefact Claude

Le code de l'application est écrit dans l'artefact Claude « Dépôt Champ Monsieur »
(slug `ea0ed89d-e4cf-417f-852f-116b2b103ed3`). Le propriétaire le modifie dans le chat Claude.
`source/artefact.html` en est une copie exacte : ne la modifie jamais à la main.
Une modification demandée directement ici doit d'abord être faite dans l'artefact (avec son accord), puis reprise.

## « Mets à jour l'application depuis l'artefact »

1. Récupérer la version actuelle de l'artefact avec l'outil `read_file` du serveur claude-artifacts
   (`slug` ci-dessus, `paths: ["index.html"]`) et copier le fichier enregistré sur `source/artefact.html`.
2. `cd tools/node && npm install` (Firebase SDK, outils Firebase, émulateurs), si `node_modules` manque.
3. `python3 tools/build.py` : applique les adaptations (liste `PATCHES`) et construit `docs/`.
   Si une adaptation ne s'applique plus, adapter le texte recherché à la nouvelle version, sans changer son intention.
4. Tester avec les émulateurs (voir README) : inscription, vérification d'e-mail, validation par l'admin,
   catalogue, brouette, réservation, déconnexion. Une base factice `demo-depot` est utilisée avec `?emu`.
5. Si l'artefact écrit dans une nouvelle collection Firestore, ajouter ses règles dans `firestore.rules`
   et dire au propriétaire de les coller dans la console Firebase (Firestore > Règles > Publier).
6. Commit sur `main` et push : le site est à jour 1 à 2 minutes plus tard.

## Points d'attention

- `web/app-shell.js` remplace `window.claude.use('db'|'user'|'assets')` des artefacts par Firebase (API Firestore compat).
  `acquire()` (verrou d'un article) est émulé dans la collection `verrous`. Les photos sont stockées dans `photos/`.
  `claude.use('downloads')` renvoie `save({filename, data})`, qui télécharge le fichier via un lien `download`.
- Le premier compte devenu administrateur est enregistré dans `meta/owner` (ne jamais le modifier).
- Les données de l'artefact (version d'essai) et celles de l'application (vraie base) sont séparées.
