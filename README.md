# GitQuest

[![Tests](https://github.com/XIAN005/gitquest/actions/workflows/tests.yml/badge.svg)](https://github.com/XIAN005/gitquest/actions/workflows/tests.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-3fb950.svg)](LICENSE)
[![Jouer en ligne](https://img.shields.io/badge/jouer-en%20ligne-58a6ff.svg)](https://xian005.github.io/gitquest/)
[![Version CLI](https://img.shields.io/badge/CLI-npm%20run%20play-bc8cff.svg)](#version-100--terminal)

**Apprends Git et GitHub en jouant, dans ton navigateur ou dans ton terminal.**

GitQuest est un jeu pédagogique en français : un terminal simulé, **16 missions**
progressives, un graphe de commits vivant, un **dépôt GitHub fictif**, des
pull requests et un bac à sable pour expérimenter sans risque. Aucune
installation, aucune dépendance, aucun compte.

**▶ Jouer en ligne : <https://xian005.github.io/gitquest/>**

```text
  ~/recipe-book (main) $ git status
  Sur la branche main
  Votre branche est à jour avec « origin/main ».

  ~/recipe-book (main) $ gh pr create --title "Ajoute la tarte au citron"
  Création de la pull request pour joueur/recipe-book…
  #1 Ajoute la tarte au citron
  https://github.com/joueur/recipe-book/pull/1
```

## Deux façons de jouer

### 🌐 Dans le navigateur

Ouvre <https://xian005.github.io/gitquest/>. L'interface montre le terminal, le
graphe des commits, les fichiers, l'état du dépôt GitHub et les pull requests.

### 💻 En 100 % terminal

```bash
git clone https://github.com/XIAN005/gitquest.git
cd gitquest
npm run play
```

La version CLI reprend les mêmes 16 missions, avec les couleurs, l'historique
des commandes, la sauvegarde de progression et des commandes de confort :

```text
  missions        lister les missions
  mission 12      aller à la mission 12
  next            mission suivante
  hint            indice
  solution        solution
  sandbox         bac à sable
  graph           graphe des commits en ASCII
  cheat           aide-mémoire
  reset           effacer la progression
  quit            quitter
```

Options : `node cli.js --mission 12`, `--sandbox`, `--reset`, `--no-color`,
`--help`. La progression est enregistrée dans `~/.gitquest-cli.json`
(personnalisable avec `GITQUEST_SAVE`).

## Pourquoi GitQuest ?

Git s'apprend mieux en manipulant. Mais sur un vrai dépôt, une mauvaise commande
fait peur. Ici, tout est simulé : on peut casser, fusionner, annuler, pousser,
créer une pull request et recommencer autant de fois que nécessaire.

- **Un vrai terminal** : `git init`, `status`, `add`, `commit`, `log`, `diff`,
  `branch`, `switch`, `merge`, `reset`, `restore`, `remote`, `push`, `pull`,
  `fetch`, `clone`, et les commandes `gh pr`.
- **16 missions** qui suivent une progression pédagogique, chacune avec un
  objectif concret, un indice et une solution.
- **Un dépôt GitHub simulé** : branches distantes, avance/retard, pull requests
  ouvertes, fusionnées ou fermées. Rien ne quitte ta machine.
- **Un graphe de commits** qui se dessine en direct : branches locales,
  branches distantes, fusions, position de `HEAD`.
- **Un panneau de fichiers** qui montre la frontière entre copie de travail,
  index et dépôt.
- **XP, progression et sauvegarde locale** : on peut fermer l'onglet et reprendre.
- **Un bac à sable** avec deux branches divergentes et un `origin` déjà prêt.
- **Zéro backend, zéro dépendance** : du HTML, du CSS, du JavaScript et Node.js
  pour la version terminal.

## Lancer le jeu dans le navigateur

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
| 12 | Le pont vers GitHub | `git remote add` : relier un dépôt distant |
| 13 | Publier son travail | `git push -u` : publier et suivre une branche |
| 14 | Ramener une copie | `git clone` : récupérer un projet existant |
| 15 | Le travail des autres | `git pull` : intégrer les commits distants |
| 16 | La pull request | branche, push, `gh pr create`, `gh pr merge`, pull |

Le bac à sable est accessible à tout moment depuis l'en-tête du jeu ou avec la
commande `sandbox` en CLI.

## Commandes simulées

### Git local

| Commande | Effet |
|----------|-------|
| `git init` | initialise le dépôt |
| `git status` | affiche l'état des trois zones et le suivi distant |
| `git add <fichier>` / `git add .` | indexe des changements |
| `git commit -m "message"` | crée un commit |
| `git log [--oneline] [--all] [--graph]` | affiche l'historique |
| `git diff [--staged]` | affiche les différences |
| `git branch [nom]` / `-d` / `-r` / `-a` / `-vv` | liste, crée ou supprime une branche |
| `git switch [-c] <nom>` / `git checkout` | change de branche |
| `git merge <nom>` / `--abort` | fusionne, ou annule une fusion |
| `git reset [--soft\|--mixed\|--hard] <ref>` | déplace la branche courante |
| `git restore [--staged] <fichier>` | restaure un fichier |
| `git rm [--cached] <fichier>` | supprime un fichier |
| `git show <ref>` | détaille un commit |

### GitHub et dépôts distants

| Commande | Effet |
|----------|-------|
| `git remote add origin <url>` | ajoute un dépôt distant |
| `git remote -v` / `remove` / `get-url` | inspecte ou modifie les remotes |
| `git push [-u] [origin] [branche]` | publie les commits locaux |
| `git fetch [origin]` | télécharge sans fusionner |
| `git pull [origin] [branche]` | télécharge et fusionne |
| `git clone <url>` | copie un dépôt distant et configure `origin` |
| `gh repo view` | affiche le dépôt GitHub simulé |
| `gh pr create --title "..." --head <branche> --base main` | ouvre une pull request |
| `gh pr list` / `gh pr view <n>` | liste ou détaille les pull requests |
| `gh pr merge <n> [--squash]` | fusionne une pull request |
| `gh pr close <n>` | ferme une pull request |

Le simulateur ajoute quelques commandes pratiques : `ls`, `cat`, `edit`,
`append`, `help`, `clear`. `edit fichier "contenu"` remplace un fichier
(`\n` pour un saut de ligne) ; dans la vraie vie, on utiliserait son éditeur.

## Structure du projet

```text
gitquest/
├── index.html              # structure de l'interface web
├── cli.js                  # version 100 % terminal
├── assets/
│   └── styles.css          # thème sombre, responsive
├── js/
│   ├── engine.js           # moteur Git + GitHub simulé (aucune dépendance)
│   ├── levels.js           # 16 missions, scénarios, aide-mémoire
│   └── app.js              # terminal, graphe, GitHub, progression, modales
├── tests/
│   ├── engine.test.js      # moteur et validation des missions
│   ├── remote.test.js      # remote, push, pull, clone, pull requests
│   └── cli.test.js         # parcours complet de la version terminal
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
engine.run('git remote add origin https://github.com/joueur/recipe-book.git');
engine.run('git push -u origin main');
console.log(engine.run('git log --oneline').lines);
```

## Tests

```bash
npm test
```

Les 26 tests couvrent les commandes principales, les branches, les fusions,
les conflits, les annulations, les remotes, `push`, `pull`, `clone`, les pull
requests, la validation de chaque mission par sa solution et le parcours
complet de la version CLI.

## Contribuer

Les idées de missions, corrections et traductions sont bienvenues.

1. Fork le dépôt.
2. Crée une branche : `git switch -c ma-mission`.
3. Ajoute une mission dans `js/levels.js` (titre, histoire, objectif, indice,
   solution, `setup`, `check`).
4. Vérifie que `npm test` passe : chaque mission est automatiquement validée
   par sa propre solution, dans le navigateur comme en CLI.
5. Ouvre une pull request.

## Avertissement

GitQuest est une **simulation pédagogique**. Le moteur reproduit les concepts
essentiels de Git et de GitHub (arbres, index, commits, branches, fusions,
remotes, pull requests), pas les détails de bas niveau ni le vrai réseau. Le
dépôt GitHub et les pull requests sont fictifs : aucune donnée n'est envoyée
sur Internet. Pour aller plus loin :
[le livre Pro Git en français](https://git-scm.com/book/fr/v2).

## Licence

[MIT](LICENSE) — utilise, modifie et partage librement.
