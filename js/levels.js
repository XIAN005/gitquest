/*
 * GitQuest — missions, scénarios et aide-mémoire.
 * Chargé après engine.js. Exporte { levels, sandbox, cheatSheet }.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GitQuestLevels = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function readme(body) {
    return '# Mon carnet de recettes\n\n' + body;
  }

  var BASE = readme('## Recettes\n\n- Crêpes\n');

  function initRepo(e, files) {
    e.reset();
    e.run('git init');
    if (files) {
      Object.keys(files).forEach(function (p) { e.work[p] = files[p]; });
    }
  }

  function commitAll(e, message) {
    e.run('git add .');
    e.run('git commit -m "' + message + '"');
  }

  function commitCount(e) {
    return e.currentLog().length;
  }

  function tree(e) {
    return e.headTree();
  }

  function used(ctx, regex) {
    return ctx.history.some(function (cmd) { return regex.test(cmd); });
  }

  var levels = [
    {
      id: 'init',
      title: 'Le premier sceau',
      story: 'Bienvenue dans GitQuest ! Tu viens d\'ouvrir ton carnet de recettes, ' +
        'mais rien n\'est encore protégé. Pour commencer une histoire versionnée, ' +
        'il faut créer un dépôt Git dans le dossier.',
      objective: 'Initialise un dépôt Git avec la commande git init.',
      hint: 'Tape simplement « git init » puis Entrée.',
      solution: ['git init'],
      lesson: 'git init crée un dossier caché .git : c\'est lui qui contient toute ' +
        'l\'histoire de ton projet. Sans lui, Git ne sait rien faire.',
      setup: function (e) {
        e.reset();
        e.work['README.md'] = BASE;
      },
      check: function (e) {
        return e.initialized;
      }
    },
    {
      id: 'status',
      title: 'La loupe',
      story: 'Le dépôt existe. Deux fichiers traînent dans le dossier : un README ' +
        'et des notes. Avant de faire quoi que ce soit, prends l\'habitude de demander ' +
        'à Git ce qu\'il voit.',
      objective: 'Affiche l\'état du dépôt avec git status.',
      hint: '« git status » ne modifie rien : c\'est une simple photo de la situation.',
      solution: ['git status'],
      lesson: 'git status répond à trois questions : qu\'est-ce qui est modifié, ' +
        'qu\'est-ce qui est prêt à être validé, et qu\'est-ce que Git ne suit pas encore ?',
      setup: function (e) {
        initRepo(e, {
          'README.md': BASE,
          'notes.txt': 'Idées : tarte aux pommes, soupe de courge.\n'
        });
      },
      check: function (e, ctx) {
        return used(ctx, /^git\s+status\b/);
      }
    },
    {
      id: 'add',
      title: 'La salle d\'attente',
      story: 'Git voit README.md mais ne le suit pas encore : il est « non suivi ». ' +
        'Pour préparer un commit, il faut d\'abord placer les fichiers dans la salle ' +
        'd\'attente, aussi appelée l\'index.',
      objective: 'Indexe uniquement README.md avec git add README.md.',
      hint: '« git add README.md » — le fichier notes.txt doit rester non suivi.',
      solution: ['git add README.md'],
      lesson: 'L\'index est ce qui entrera dans le prochain commit. On peut ainsi ' +
        'valider seulement une partie de ses modifications, proprement.',
      setup: function (e) {
        initRepo(e, {
          'README.md': BASE,
          'notes.txt': 'Idées : tarte aux pommes, soupe de courge.\n'
        });
      },
      check: function (e) {
        if (!has(e.index, 'README.md')) return false;
        if (has(e.index, 'notes.txt')) return false;
        return e.index['README.md'] === e.work['README.md'];
      }
    },
    {
      id: 'commit',
      title: 'Le premier souvenir',
      story: 'README.md est dans la salle d\'attente. Il est temps de figer ce moment ' +
        'dans l\'histoire : un commit, avec un message qui explique pourquoi.',
      objective: 'Crée ton premier commit avec un message clair.',
      hint: '« git commit -m "Ajoute le carnet de recettes" »',
      solution: ['git commit -m "Ajoute le carnet de recettes"'],
      lesson: 'Un commit est une photo complète du projet, signée et datée. ' +
        'Le message doit raconter l\'intention, pas la liste des fichiers.',
      setup: function (e) {
        initRepo(e, { 'README.md': BASE });
        e.run('git add README.md');
      },
      check: function (e) {
        return commitCount(e) >= 1 &&
          has(tree(e), 'README.md') &&
          !e.statusInfo().staged.length;
      }
    },
    {
      id: 'log',
      title: 'La machine à remonter le temps',
      story: 'Deux commits dorment maintenant dans le dépôt. Pour comprendre une ' +
        'histoire, on la relit. Git peut te la raconter, du plus récent au plus ancien.',
      objective: 'Affiche l\'historique avec git log.',
      hint: 'Essaie « git log --oneline » : une ligne par commit, c\'est très lisible.',
      solution: ['git log --oneline'],
      lesson: 'Chaque commit possède un identifiant unique (son « SHA »). ' +
        'HEAD indique le commit sur lequel tu te trouves actuellement.',
      setup: function (e) {
        initRepo(e, { 'README.md': BASE });
        commitAll(e, 'Crée le carnet de recettes');
        e.work['README.md'] = readme('## Recettes\n\n- Crêpes\n- Soupe à la tomate\n');
        commitAll(e, 'Ajoute la soupe à la tomate');
      },
      check: function (e, ctx) {
        return used(ctx, /^git\s+log\b/);
      }
    },
    {
      id: 'diff',
      title: 'Le détective',
      story: 'Tu veux ajouter une recette de soupe. Avant de valider, tu peux demander ' +
        'à Git de te montrer précisément ce qui a changé depuis le dernier commit.',
      objective: 'Ajoute « - Soupe à la tomate » au README, regarde la différence ' +
        'avec git diff, puis valide le tout dans un nouveau commit.',
      hint: '« edit README.md "..." » remplace le fichier (utilise \\n pour un retour ' +
        'à la ligne), puis « git diff », « git add README.md », « git commit -m "..." ».',
      solution: [
        'edit README.md "# Mon carnet de recettes\\n\\n## Recettes\\n\\n- Crêpes\\n- Soupe à la tomate\\n"',
        'git diff',
        'git add README.md',
        'git commit -m "Ajoute la soupe à la tomate"'
      ],
      lesson: 'git diff compare la copie de travail et l\'index. Les lignes vertes ' +
        'sont ajoutées, les rouges supprimées. --staged compare l\'index au dernier commit.',
      setup: function (e) {
        initRepo(e, { 'README.md': BASE });
        commitAll(e, 'Crée le carnet de recettes');
      },
      check: function (e, ctx) {
        var content = tree(e)['README.md'] || '';
        return commitCount(e) >= 2 &&
          used(ctx, /^git\s+diff\b/) &&
          content.indexOf('Soupe') !== -1;
      }
    },
    {
      id: 'branch',
      title: 'La bifurcation',
      story: 'Tu as envie de tester une idée de dessert sans abîmer la version stable ' +
        'du carnet. Git permet de créer une branche : un univers parallèle qui part ' +
        'du commit actuel.',
      objective: 'Crée la branche « experience » et bascule dessus.',
      hint: 'Une seule commande suffit : « git switch -c experience ».',
      solution: ['git switch -c experience'],
      lesson: 'Une branche n\'est qu\'un étiquette mobile posée sur un commit. ' +
        'La créer est instantané et ne copie aucun fichier.',
      setup: function (e) {
        initRepo(e, { 'README.md': BASE });
        commitAll(e, 'Crée le carnet de recettes');
      },
      check: function (e) {
        return has(e.branches, 'experience') && e.head === 'experience';
      }
    },
    {
      id: 'parallel',
      title: 'Le travail en parallèle',
      story: 'Te voilà sur la branche « experience ». Ici, tu peux écrire une recette ' +
        'audacieuse : la branche principale « main » ne bougera pas.',
      objective: 'Sur la branche experience, ajoute « - Tarte au citron » au README ' +
        'et valide ce changement dans un commit.',
      hint: '« append README.md "- Tarte au citron\\n" », puis « git add . » et ' +
        '« git commit -m "Essaie la tarte au citron" ».',
      solution: [
        'append README.md "- Tarte au citron\\n"',
        'git add .',
        'git commit -m "Essaie la tarte au citron"'
      ],
      lesson: 'Chaque branche avance indépendamment. Un commit sur « experience » ' +
        'ne déplace pas « main ». C\'est parfait pour expérimenter sans risque.',
      setup: function (e) {
        initRepo(e, { 'README.md': BASE });
        commitAll(e, 'Crée le carnet de recettes');
        e.run('git branch experience');
        e.run('git switch experience');
      },
      check: function (e) {
        if (e.head !== 'experience') return false;
        if (!has(e.branches, 'experience')) return false;
        return e.branches.experience !== e.branches.main;
      }
    },
    {
      id: 'merge',
      title: 'La fusion',
      story: 'L\'expérience est concluante : la tarte au citron mérite sa place dans ' +
        'la version principale. Il faut maintenant ramener le travail de « experience » ' +
        'dans « main ».',
      objective: 'Bascule sur main, puis fusionne la branche experience.',
      hint: '« git switch main » puis « git merge experience ».',
      solution: ['git switch main', 'git merge experience'],
      lesson: 'Quand main n\'a pas bougé, Git fait une « avance rapide » : il déplace ' +
        'simplement l\'étiquette main sur le commit de la branche. Aucun conflit.',
      setup: function (e) {
        initRepo(e, { 'README.md': BASE });
        commitAll(e, 'Crée le carnet de recettes');
        e.run('git switch -c experience');
        e.work['README.md'] = readme('## Recettes\n\n- Crêpes\n- Tarte au citron\n');
        commitAll(e, 'Essaie la tarte au citron');
        e.run('git switch main');
      },
      check: function (e) {
        if (e.head !== 'main' || !has(e.branches, 'experience')) return false;
        return e.isAncestor(e.branches.experience, e.branches.main);
      }
    },
    {
      id: 'conflict',
      title: 'Le conflit',
      story: 'Catastrophe : sur main, quelqu\'un a changé la ligne des crêpes ' +
        'pour « Crêpes au chocolat », tandis que sur « experience » la même ligne ' +
        'est devenue « Crêpes Suzette ». Les deux branches ont modifié le même endroit. ' +
        'Git va avoir besoin de toi.',
      objective: 'Fusionne experience dans main, résous le conflit en gardant les deux ' +
        'idées (« Crêpes Suzette au chocolat »), puis valide la fusion.',
      hint: '« git merge experience » signale le conflit. Remplace le contenu du README ' +
        'avec « edit README.md "..." », puis « git add README.md » et ' +
        '« git commit -m "Fusionne les recettes" ».',
      solution: [
        'git merge experience',
        'edit README.md "# Mon carnet de recettes\\n\\n## Recettes\\n\\n- Crêpes Suzette au chocolat\\n"',
        'git add README.md',
        'git commit -m "Fusionne les deux recettes"'
      ],
      lesson: 'Un conflit n\'est pas une erreur : c\'est Git qui refuse de choisir à ta ' +
        'place. On nettoie les marqueurs <<<<<<< ======= >>>>>>>, on indexe, on valide. ' +
        'Le commit de fusion a alors deux parents.',
      setup: function (e) {
        var base = readme('## Recettes\n\n- Crêpes\n');
        initRepo(e, { 'README.md': base });
        commitAll(e, 'Crée le carnet de recettes');
        e.run('git switch -c experience');
        e.work['README.md'] = base.replace('- Crêpes', '- Crêpes Suzette');
        commitAll(e, 'Recette Suzette');
        e.run('git switch main');
        e.work['README.md'] = base.replace('- Crêpes', '- Crêpes au chocolat');
        commitAll(e, 'Recette chocolat');
      },
      check: function (e) {
        if (e.merging) return false;
        if (!e.statusInfo().clean) return false;
        var log = e.currentLog();
        if (!log.length || log[0].parents.length !== 2) return false;
        var content = tree(e)['README.md'] || '';
        return content.indexOf('<<<<<<<') === -1 &&
          content.indexOf('Suzette') !== -1 &&
          content.indexOf('chocolat') !== -1;
      }
    },
    {
      id: 'reset',
      title: 'Le temps perdu',
      story: 'Tu as validé une recette de gâteau un peu trop ambitieuse. Finalement, ' +
        'tu préfères revenir à l\'état précédent, proprement, comme si ce commit ' +
        'n\'avait jamais existé.',
      objective: 'Reviens au commit précédent avec git reset --hard HEAD~1.',
      hint: '« git reset --hard HEAD~1 » — HEAD~1 désigne le parent du commit actuel.',
      solution: ['git reset --hard HEAD~1'],
      lesson: 'reset --hard déplace la branche ET écrase la copie de travail. ' +
        'Le commit abandonné reste quelque temps dans le reflog, mais ne fait plus ' +
        'partie de l\'histoire visible. À manier avec précaution.',
      setup: function (e) {
        initRepo(e, { 'README.md': BASE });
        commitAll(e, 'Crée le carnet de recettes');
        e.work['README.md'] = readme('## Recettes\n\n- Crêpes\n- Soupe à la tomate\n');
        commitAll(e, 'Ajoute la soupe');
        e.work['README.md'] = readme('## Recettes\n\n- Crêpes\n- Soupe à la tomate\n- Gâteau au chocolat\n');
        commitAll(e, 'Ajoute le gâteau');
      },
      check: function (e, ctx) {
        if (!used(ctx, /^git\s+reset\b/)) return false;
        if (e.merging || !e.statusInfo().clean) return false;
        var content = tree(e)['README.md'] || '';
        return commitCount(e) === 2 && content.indexOf('Gâteau') === -1;
      }
    }
  ];

  var sandbox = {
    id: 'sandbox',
    title: 'Bac à sable',
    story: 'Un petit dépôt avec deux branches divergentes. Rien à réussir ici : ' +
      'explore, casse, répare. C\'est en manipulant qu\'on apprend.',
    objective: 'Libre : essaie git log --all --graph, crée une branche, fusionne, ' +
      'puis annule avec git reset. Tape « help » si besoin.',
    hint: 'Utilise l\'aide-mémoire à gauche, ou tape « help » dans le terminal.',
    solution: [],
    lesson: '',
    setup: function (e) {
      initRepo(e, { 'README.md': BASE });
      commitAll(e, 'Crée le carnet de recettes');
      e.work['README.md'] = readme('## Recettes\n\n- Crêpes\n- Soupe à la tomate\n');
      commitAll(e, 'Ajoute la soupe');
      e.run('git branch experience');
      e.run('git switch experience');
      e.work['README.md'] = readme('## Recettes\n\n- Crêpes\n- Soupe à la tomate\n- Tarte au citron\n');
      commitAll(e, 'Essaie la tarte au citron');
      e.run('git switch main');
    },
    check: function () { return false; }
  };

  var cheatSheet = [
    {
      title: 'Bases',
      items: [
        { cmd: 'git status', desc: 'état des fichiers' },
        { cmd: 'git add <fichier>', desc: 'indexer un fichier' },
        { cmd: 'git add .', desc: 'tout indexer' },
        { cmd: 'git commit -m "message"', desc: 'créer un commit' },
        { cmd: 'git log --oneline', desc: 'historique compact' },
        { cmd: 'git diff', desc: 'changements non indexés' },
        { cmd: 'git diff --staged', desc: 'changements indexés' }
      ]
    },
    {
      title: 'Branches',
      items: [
        { cmd: 'git branch', desc: 'lister les branches' },
        { cmd: 'git switch -c <nom>', desc: 'créer et basculer' },
        { cmd: 'git switch <nom>', desc: 'basculer sur une branche' },
        { cmd: 'git merge <nom>', desc: 'fusionner dans la branche courante' },
        { cmd: 'git log --all --graph', desc: 'voir toutes les branches' }
      ]
    },
    {
      title: 'Réparer',
      items: [
        { cmd: 'git restore <fichier>', desc: 'annuler des modifications' },
        { cmd: 'git restore --staged <fichier>', desc: 'désindexer' },
        { cmd: 'git reset --soft HEAD~1', desc: 'annuler un commit, garder les fichiers' },
        { cmd: 'git reset --hard HEAD~1', desc: 'revenir au commit précédent' },
        { cmd: 'git merge --abort', desc: 'abandonner une fusion' }
      ]
    },
    {
      title: 'Simulateur',
      items: [
        { cmd: 'edit <fichier> "contenu"', desc: 'remplacer un fichier (\\n = saut de ligne)' },
        { cmd: 'append <fichier> "texte"', desc: 'ajouter à la fin' },
        { cmd: 'cat <fichier>', desc: 'lire un fichier' },
        { cmd: 'ls', desc: 'lister les fichiers' },
        { cmd: 'help', desc: 'toutes les commandes' }
      ]
    }
  ];

  return { levels: levels, sandbox: sandbox, cheatSheet: cheatSheet };
});
