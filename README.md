# GitQuest

[![Tests](https://github.com/XIAN005/gitquest/actions/workflows/tests.yml/badge.svg)](https://github.com/XIAN005/gitquest/actions/workflows/tests.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-3fb950.svg)](LICENSE)
[![Jouer en ligne](https://img.shields.io/badge/jouer-en%20ligne-58a6ff.svg)](https://xian005.github.io/gitquest/)

**Apprends Git en jouant, directement dans ton navigateur.**

GitQuest est un jeu pédagogique en français : un terminal simulé, onze missions
progressives, un graphe de commits vivant et un bac à sable pour expérimenter
sans risque. Aucune installation, aucune dépendance, aucun compte.

**▶ Jouer en ligne : <https://xian005.github.io/gitquest/>**

```
  ~/recipe-book (main) $ git status
  Sur la branche main

  Fichiers non suivis :
          README.md

  ~/recipe-book (main) $ _
```

## Pourquoi GitQuest ?

Git s'apprend mieux en manipulant. Mais sur un vrai dépôt, une mauvaise commande
fait peur. Ici, tout est simulé : on peut casser, fusionner, annuler et
recommencer autant de fois que nécessaire.

- **Un vrai terminal** : `git init`, `status`, `add`, `commit`, `log`, `diff`,
  `branch`, `switch`, `merge`, `reset`, `restore`…
- **11 missions** qui suivent une progression pédagogique, chacune avec un
  objectif concret, un indice et une solution.
- **Un graphe de commits** qui se dessine en direct : branches, fusions,
  position de `HEAD`.
- **Un panneau de fichiers** qui montre la frontière entre copie de travail,
  index et dépôt.
- **XP, progression et sauvegarde locale** : on peut fermer l'onglet et reprendre.
- **Un bac à sable** avec deux branches divergentes pour explorer librement.
- **Zéro backend, zéro dépendance** : du HTML, du CSS et du JavaScript.

## Lancer le jeu

### En local

```bash
git clone https://github.com/XIAN005/gitquest.git
cd gitquest
python3 -m http.server 8080
```

Puis ouvre <http://localhost:8080>.

Tu peux aussi double-cliquer sur `index.html`, mais un petit serveur local est
plus fiable pour la sauvegarde de progression et les règles de sécurité du
navigateur.

### Sur GitHub Pages

Le dépôt officiel est déjà publié sur
<https://xian005.github.io/gitquest/>. Pour publier ta propre copie :

1. Crée un dépôt public sur GitHub et pousse le projet :

   ```bash
   git remote add origin https://github.com/<ton-compte>/gitquest.git
   git push -u origin main
   ```

2. Dans le dépôt GitHub : **Settings → Pages**.
3. Source : **Deploy from a branch**, branche `main`, dossier `/ (root)`.
4. GitHub publie le jeu sur `https://<ton-compte>.github.io/gitquest/`.

Si le dépôt s'appelle `<ton-compte>.github.io`, l'adresse sera simplement
`https://<ton-compte>.github.io/`.

## Les missions

| # | Mission | Ce qu'on apprend |
|---|---------|------------------|
| 1 | Le premier sceau | `git init` : créer un dépôt |
| 2 | La loupe | `git status` : lire l'état des fichiers |
| 3 | La salle d'attente | `git add` : indexer sélectivement |
| 4 | Le premier souvenir | `git commit` : figer un état |
| 5 | La machine à remonter le temps | `git log` : relire l'historique |
| 6 | Le détective | `git diff` : comparer avant de valider |
| 7 | La bifurcation | `git switch -c` : créer une branche |
| 8 | Le travail en parallèle | commits isolés par branche |
| 9 | La fusion | `git merge`, avance rapide |
| 10 | Le conflit | résoudre un conflit et créer un commit de fusion |
| 11 | Le temps perdu | `git reset --hard` : revenir en arrière |

Le bac à sable est accessible à tout moment depuis l'en-tête du jeu.

## Commandes simulées

| Commande | Effet |
|----------|-------|
| `git init` | initialise le dépôt |
| `git status` | affiche l'état des trois zones |
| `git add <fichier>` / `git add .` | indexe des changements |
| `git commit -m "message"` | crée un commit |
| `git log [--oneline] [--all] [--graph]` | affiche l'historique |
| `git diff [--staged]` | affiche les différences |
| `git branch [nom]` / `-d` | liste, crée ou supprime une branche |
| `git switch [-c] <nom>` / `git checkout` | change de branche |
| `git merge <nom>` / `--abort` | fusionne, ou annule une fusion |
| `git reset [--soft\|--mixed\|--hard] <ref>` | déplace la branche courante |
| `git restore [--staged] <fichier>` | restaure un fichier |
| `git rm [--cached] <fichier>` | supprime un fichier |
| `git show <ref>` | détaille un commit |

Le simulateur ajoute quelques commandes pratiques : `ls`, `cat`, `edit`,
`append`, `help`, `clear`. `edit fichier "contenu"` remplace un fichier
(`\n` pour un saut de ligne) ; dans la vraie vie, on utiliserait son éditeur.

Les commandes `remote`, `push`, `pull` et `fetch` sont reconnues mais expliquent
qu'elles concernent un serveur distant : GitQuest reste local.

## Structure du projet

```
gitquest/
├── index.html              # structure de l'interface
├── assets/
│   └── styles.css          # thème sombre, responsive
├── js/
│   ├── engine.js           # moteur Git simulé (aucune dépendance)
│   ├── levels.js           # missions, scénarios, aide-mémoire
│   └── app.js              # terminal, graphe, progression, modales
├── tests/
│   └── engine.test.js      # tests du moteur et des missions
└── package.json
```

Le moteur est utilisable sans navigateur :

```js
const GitEngine = require('./js/engine.js');
const engine = new GitEngine();
engine.run('git init');
engine.work['README.md'] = '# Bonjour\n';
engine.run('git add README.md');
engine.run('git commit -m "Premier commit"');
console.log(engine.run('git log --oneline').lines);
```

## Tests

```bash
npm test
# ou
node --test tests/engine.test.js
```

Les tests couvrent les commandes principales, les branches, les fusions,
les conflits, les annulations, ainsi que la validation de chaque mission par
sa solution.

## Contribuer

Les idées de missions, corrections et traductions sont bienvenues.

1. Fork le dépôt.
2. Crée une branche : `git switch -c ma-mission`.
3. Ajoute une mission dans `js/levels.js` (titre, histoire, objectif, indice,
   solution, `setup`, `check`).
4. Vérifie que `npm test` passe : chaque mission est automatiquement validée
   par sa propre solution.
5. Ouvre une pull request.

## Avertissement

GitQuest est une **simulation pédagogique**. Le moteur reproduit les concepts
essentiels de Git (arbres, index, commits, branches, fusions), pas les détails
de bas niveau ni les commandes réseau. Pour aller plus loin :
[le livre Pro Git en français](https://git-scm.com/book/fr/v2).

## Licence

[MIT](LICENSE) — utilise, modifie et partage librement.
