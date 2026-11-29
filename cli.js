#!/usr/bin/env node
/*
 * GitQuest CLI — la même aventure Git & GitHub, mais 100 % dans le terminal.
 * Aucune dépendance : Node.js suffit.
 */
'use strict';

const readline = require('node:readline');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const GitEngine = require('./js/engine.js');
const data = require('./js/levels.js');
const pkg = require('./package.json');

const LEVELS = data.levels;
const SANDBOX = data.sandbox;
const CHEAT = data.cheatSheet;
const XP_PER_LEVEL = 100;
const SAVE_FILE = process.env.GITQUEST_SAVE || path.join(os.homedir(), '.gitquest-cli.json');
const USE_COLOR = process.stdout.isTTY && !process.env.NO_COLOR &&
  !process.argv.includes('--no-color');

/* ------------------------------------------------------------------ couleurs */

function paint(code, text) {
  return USE_COLOR ? '\x1b[' + code + 'm' + text + '\x1b[0m' : String(text);
}

const bold = (s) => paint('1', s);
const dim = (s) => paint('2', s);
const red = (s) => paint('31', s);
const green = (s) => paint('32', s);
const yellow = (s) => paint('33', s);
const blue = (s) => paint('34', s);
const magenta = (s) => paint('35', s);
const cyan = (s) => paint('36', s);
const gray = (s) => paint('90', s);

function styleFor(cls) {
  switch (cls) {
    case 'ok': return green;
    case 'err': return red;
    case 'warn': return yellow;
    case 'muted': return dim;
    case 'head': return bold;
    case 'branch': return magenta;
    case 'staged': return green;
    case 'unstaged': return yellow;
    case 'file': return blue;
    default: return (s) => s;
  }
}

function termWidth() {
  return Math.max(54, Math.min((process.stdout.columns || 88) - 2, 100));
}

function wrap(text, width) {
  const out = [];
  String(text == null ? '' : text).split('\n').forEach(function (paragraph) {
    if (!paragraph) {
      out.push('');
      return;
    }
    let line = '';
    paragraph.split(/\s+/).forEach(function (word) {
      if (!line) line = word;
      else if (line.length + 1 + word.length <= width) line += ' ' + word;
      else {
        out.push(line);
        line = word;
      }
    });
    if (line) out.push(line);
  });
  return out;
}

function printWrapped(text, colorFn) {
  const fn = colorFn || ((s) => s);
  wrap(text, termWidth()).forEach(function (line) {
    console.log('  ' + fn(line));
  });
}

/* --------------------------------------------------------------------- état */

const engine = new GitEngine();
let state = { level: 0, completed: [], sandbox: false };
let ctx = { history: [] };
let rl = null;
let pendingConfirm = null;

function save() {
  if (state.sandbox) return;
  try {
    fs.mkdirSync(path.dirname(SAVE_FILE), { recursive: true });
    fs.writeFileSync(SAVE_FILE, JSON.stringify({
      version: 2,
      level: state.level,
      completed: state.completed
    }, null, 2) + '\n');
  } catch (e) {
    /* La progression reste en mémoire si le disque refuse. */
  }
}

function loadSave() {
  try {
    const saved = JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8'));
    if (!saved || !Array.isArray(saved.completed)) return null;
    const completed = saved.completed.filter(function (id) {
      return LEVELS.some(function (level) { return level.id === id; });
    });
    const level = typeof saved.level === 'number'
      ? Math.max(0, Math.min(saved.level, LEVELS.length - 1))
      : 0;
    return { level: level, completed: completed };
  } catch (e) {
    return null;
  }
}

function currentLevel() {
  return state.sandbox ? SANDBOX : LEVELS[state.level];
}

/* ------------------------------------------------------------------- affichage */

function printBanner() {
  console.log('');
  console.log('  ' + bold(magenta('GITQUEST')) + '  ' +
    dim('v' + pkg.version + ' · Git & GitHub en terminal'));
  console.log('  ' + dim(LEVELS.length + ' missions · terminal simulé · progression sauvegardée'));
  console.log('  ' + dim('Tape « help » pour les commandes, « quit » pour sortir.'));
  console.log('');
}

function printRule() {
  console.log('  ' + dim('─'.repeat(Math.min(termWidth(), 72))));
}

function printMissionHeader(level, free) {
  console.log('');
  printRule();
  if (free) {
    console.log('  ' + cyan('MODE LIBRE') + '  ' + dim(level.title));
  } else {
    console.log('  ' + cyan('MISSION ' + (state.level + 1) + ' / ' + LEVELS.length) +
      '  ' + magenta(level.theme || 'Bases') +
      '  ' + dim('+' + XP_PER_LEVEL + ' XP'));
    console.log('  ' + bold(level.title));
  }
  console.log('');
  printWrapped(level.story, dim);
  console.log('');
  console.log('  ' + yellow('◆ Objectif'));
  printWrapped(level.objective);
  console.log('');
  console.log('  ' + dim('Indice : « hint » · Solution : « solution » · Aide : « help »'));
  console.log('');
}

function printEngineLines(lines) {
  (lines || []).forEach(function (item) {
    const text = String(item.text == null ? '' : item.text);
    if (item.cls === 'diff') {
      text.split('\n').forEach(function (part) {
        let fn = dim;
        if (part.indexOf('diff --git') === 0 || part.indexOf('--- ') === 0 ||
            part.indexOf('+++ ') === 0) fn = bold;
        else if (part.indexOf('@@') === 0) fn = cyan;
        else if (part.charAt(0) === '+') fn = green;
        else if (part.charAt(0) === '-') fn = red;
        console.log('  ' + fn(part));
      });
      return;
    }
    const fn = styleFor(item.cls);
    text.split('\n').forEach(function (part) {
      if (part.length <= termWidth()) {
        console.log('  ' + fn(part));
      } else {
        wrap(part, termWidth()).forEach(function (piece) {
          console.log('  ' + fn(piece));
        });
      }
    });
  });
}

function prompt() {
  const branch = engine.initialized ? engine.head : 'main';
  rl.setPrompt('  ' + green('~/recipe-book') + ' ' +
    magenta('(' + branch + ')') + ' ' + cyan('$') + ' ');
  rl.prompt();
}

function echo(raw) {
  const branch = engine.initialized ? engine.head : 'main';
  console.log('  ' + green('~/recipe-book') + ' ' + magenta('(' + branch + ')') + ' ' +
    cyan('$') + ' ' + raw);
}

function clearScreen() {
  if (process.stdout.isTTY) process.stdout.write('\x1b[2J\x1b[H');
  else console.log('\n'.repeat(3));
}

/* ------------------------------------------------------------------- missions */

function startMission(index) {
  state.sandbox = false;
  state.level = Math.max(0, Math.min(index, LEVELS.length - 1));
  const level = LEVELS[state.level];
  engine.reset();
  try {
    level.setup(engine);
  } catch (e) {
    console.log('  ' + red('Erreur de préparation de la mission : ' + e.message));
  }
  ctx = { history: [] };
  printMissionHeader(level, false);
  save();
}

function startSandbox() {
  state.sandbox = true;
  engine.reset();
  try {
    SANDBOX.setup(engine);
  } catch (e) {
    console.log('  ' + red('Erreur de préparation du bac à sable : ' + e.message));
  }
  ctx = { history: [] };
  printMissionHeader(SANDBOX, true);
}

function evaluate() {
  if (state.sandbox) return false;
  const level = LEVELS[state.level];
  if (!level || state.completed.indexOf(level.id) !== -1) return false;
  let passed = false;
  try {
    passed = !!level.check(engine, ctx);
  } catch (e) {
    console.log('  ' + red('Erreur de vérification : ' + e.message));
  }
  if (!passed) return false;

  state.completed.push(level.id);
  save();
  console.log('');
  console.log('  ' + green('✓ Mission accomplie !') + '  ' + yellow('+' + XP_PER_LEVEL + ' XP'));
  printWrapped(level.lesson, dim);
  console.log('');
  if (state.completed.length >= LEVELS.length) {
    console.log('  ' + bold('Tape « next » pour voir le bilan final.'));
  } else {
    console.log('  ' + bold('Tape « next » pour passer à la mission suivante.'));
  }
  return true;
}

function nextMission() {
  if (state.sandbox) {
    startMission(state.level);
    return;
  }
  if (state.completed.length >= LEVELS.length) {
    printEnd();
    return;
  }
  let next = state.level + 1;
  while (next < LEVELS.length && state.completed.indexOf(LEVELS[next].id) !== -1) next++;
  if (next >= LEVELS.length) {
    printEnd();
    return;
  }
  startMission(next);
}

function printEnd() {
  const done = state.completed.length;
  console.log('');
  printRule();
  console.log('  ' + bold(green('BRAVO, TU PARLES GIT ET GITHUB !')));
  console.log('');
  printWrapped('Tu as terminé ' + done + ' mission' + (done > 1 ? 's' : '') + ' et gagné ' +
    (done * XP_PER_LEVEL) + ' XP. Tu sais créer un dépôt, valider, brancher, fusionner, ' +
    'réparer, publier sur GitHub et ouvrir une pull request.', dim);
  console.log('');
  console.log('  ' + dim('Rejoue une mission : « mission 3 » · Bac à sable : « sandbox » · ' +
    'Recommencer : « reset »'));
  console.log('');
}

/* ---------------------------------------------------------------- aide-mémoire */

function printMissions() {
  console.log('');
  console.log('  ' + bold('Parcours GitQuest'));
  console.log('');
  LEVELS.forEach(function (level, i) {
    const done = state.completed.indexOf(level.id) !== -1;
    const current = !state.sandbox && i === state.level;
    const marker = done ? green('✓') : current ? cyan('▶') : dim('·');
    const title = current ? bold(level.title) : level.title;
    console.log('  ' + marker + ' ' + String(i + 1).padStart(2, ' ') + '. ' +
      title.padEnd(30) + ' ' + dim(level.theme || 'Bases'));
  });
  console.log('');
  console.log('  ' + dim('« mission <n> » pour aller à une mission, « next » pour continuer.'));
  console.log('');
}

function printCheat() {
  console.log('');
  console.log('  ' + bold('Aide-mémoire GitQuest'));
  CHEAT.forEach(function (group) {
    console.log('');
    console.log('  ' + cyan(group.title));
    group.items.forEach(function (item) {
      const cmd = item.cmd.length > 38 ? item.cmd : item.cmd.padEnd(38);
      console.log('    ' + green(cmd) + ' ' + dim(item.desc));
    });
  });
  console.log('');
}

function printGraph() {
  const graph = engine.getGraph();
  console.log('');
  if (!graph.commits.length) {
    console.log('  ' + dim('Aucun commit pour l\'instant.'));
    console.log('');
    return;
  }
  console.log('  ' + bold('Graphe des commits'));
  console.log('');
  graph.commits.forEach(function (commit, index) {
    const labels = [];
    graph.branches.forEach(function (branch) {
      if (branch.id === commit.id) {
        labels.push(branch.name === graph.head ? 'HEAD -> ' + branch.name : branch.name);
      }
    });
    graph.remotes.forEach(function (remote) {
      if (remote.id === commit.id) labels.push(remote.name);
    });
    const isHead = commit.id === graph.headId;
    console.log('  ' + (isHead ? cyan('*') : dim('*')) + ' ' +
      yellow(commit.short) + ' ' + commit.message +
      (labels.length ? ' ' + magenta('(' + labels.join(', ') + ')') : ''));
    if (index < graph.commits.length - 1) console.log('  ' + dim('|'));
  });
  console.log('');
}

function printHelp() {
  console.log('');
  console.log('  ' + bold('Commandes du jeu'));
  const rows = [
    ['missions', 'lister les missions et la progression'],
    ['mission <n>', 'aller à une mission'],
    ['next', 'mission suivante'],
    ['restart', 'recommencer la mission courante'],
    ['hint', 'afficher un indice'],
    ['solution', 'afficher la solution'],
    ['sandbox', 'ouvrir le bac à sable'],
    ['graph', 'afficher le graphe des commits'],
    ['cheat', 'afficher l\'aide-mémoire'],
    ['reset', 'effacer toute la progression'],
    ['save', 'sauvegarder (automatique après chaque mission)'],
    ['quit', 'quitter le jeu']
  ];
  rows.forEach(function (row) {
    console.log('    ' + green(row[0].padEnd(16)) + ' ' + dim(row[1]));
  });
  console.log('');
  console.log('  ' + bold('Commandes Git et GitHub'));
  printEngineLines(engine.help().lines);
  console.log('');
}

/* ------------------------------------------------------------------ commandes */

function printSuccessAlready() {
  console.log('  ' + dim('Mission déjà terminée. Tape « next » pour continuer.'));
}

function handleMeta(raw) {
  const parts = raw.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const arg = parts[1];

  if (cmd === 'quit' || cmd === 'exit' || cmd === 'q') {
    save();
    console.log('');
    console.log('  ' + green('À bientôt dans GitQuest !') + ' ' + dim('Ta progression est sauvegardée.'));
    console.log('');
    rl.close();
    process.exit(0);
    return true;
  }

  if (cmd === 'help' || cmd === '?') {
    printHelp();
    return true;
  }

  if (cmd === 'missions' || cmd === 'mission') {
    if (cmd === 'mission' && arg) {
      const n = parseInt(arg, 10);
      if (isNaN(n) || n < 1 || n > LEVELS.length) {
        console.log('  ' + red('Mission inconnue. Utilise un nombre entre 1 et ' + LEVELS.length + '.'));
      } else {
        startMission(n - 1);
      }
    } else {
      printMissions();
    }
    return true;
  }

  if (cmd === 'next') {
    nextMission();
    return true;
  }

  if (cmd === 'restart') {
    if (state.sandbox) startSandbox();
    else startMission(state.level);
    return true;
  }

  if (cmd === 'hint') {
    if (state.sandbox) console.log('  ' + dim('Mode libre : explore, il n\'y a pas d\'objectif unique.'));
    else {
      console.log('');
      printWrapped(currentLevel().hint, yellow);
      console.log('');
    }
    return true;
  }

  if (cmd === 'solution') {
    const level = currentLevel();
    if (!level.solution.length) {
      console.log('  ' + dim('Mode libre : il n\'y a pas de solution unique.'));
      return true;
    }
    console.log('');
    console.log('  ' + bold('Solution — ' + level.title));
    console.log('');
    level.solution.forEach(function (step, i) {
      console.log('  ' + cyan(String(i + 1) + '.') + ' ' + green(step));
    });
    console.log('');
    console.log('  ' + dim('Ce n\'est qu\'une façon de faire. Essaie d\'abord par toi-même !'));
    console.log('');
    return true;
  }

  if (cmd === 'sandbox') {
    startSandbox();
    return true;
  }

  if (cmd === 'graph') {
    printGraph();
    return true;
  }

  if (cmd === 'cheat' || cmd === 'cheatsheet') {
    printCheat();
    return true;
  }

  if (cmd === 'clear') {
    clearScreen();
    printBanner();
    return true;
  }

  if (cmd === 'save') {
    save();
    console.log('  ' + green('Progression sauvegardée dans ' + SAVE_FILE));
    return true;
  }

  if (cmd === 'reset') {
    pendingConfirm = 'reset';
    console.log('  ' + yellow('Effacer toute la progression et repartir de la mission 1 ? (oui/non)'));
    return true;
  }

  return false;
}

function onLine(rawLine) {
  const raw = String(rawLine || '').trim();

  if (pendingConfirm === 'reset') {
    pendingConfirm = null;
    if (/^(o|oui|y|yes)$/i.test(raw)) {
      try { fs.unlinkSync(SAVE_FILE); } catch (e) { /* déjà absent */ }
      state = { level: 0, completed: [], sandbox: false };
      startMission(0);
      console.log('  ' + green('Nouvelle partie ! Bon courage.'));
    } else {
      console.log('  ' + dim('Annulé.'));
    }
    prompt();
    return;
  }

  if (!raw) {
    prompt();
    return;
  }

  if (handleMeta(raw)) {
    prompt();
    return;
  }

  echo(raw);
  const result = engine.run(raw);
  if (result.clear) clearScreen();
  else printEngineLines(result.lines);

  if (!state.sandbox) ctx.history.push(raw);
  evaluate();
  console.log('');
  prompt();
}

/* ----------------------------------------------------------------------- init */

function printUsage() {
  console.log('');
  console.log('  ' + bold('GitQuest CLI') + ' — apprends Git et GitHub dans ton terminal.');
  console.log('');
  console.log('  ' + bold('Usage'));
  console.log('    node cli.js [options]');
  console.log('');
  console.log('  ' + bold('Options'));
  console.log('    --mission <n>   commencer à la mission n (1 à ' + LEVELS.length + ')');
  console.log('    --sandbox       démarrer dans le bac à sable');
  console.log('    --reset         effacer la sauvegarde et repartir de zéro');
  console.log('    --no-color      désactiver les couleurs');
  console.log('    --help, -h      afficher cette aide');
  console.log('    --version, -v   afficher la version');
  console.log('');
  console.log('  ' + bold('Exemples'));
  console.log('    npm run play');
  console.log('    node cli.js --mission 12');
  console.log('    node cli.js --sandbox');
  console.log('');
}

function parseArgs() {
  const args = process.argv.slice(2);
  if (args.indexOf('--help') !== -1 || args.indexOf('-h') !== -1) {
    printUsage();
    process.exit(0);
  }
  if (args.indexOf('--version') !== -1 || args.indexOf('-v') !== -1) {
    console.log(pkg.version);
    process.exit(0);
  }

  let mission = null;
  let sandbox = false;
  let reset = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--sandbox') sandbox = true;
    else if (arg === '--reset') reset = true;
    else if (arg === '--mission') {
      const value = parseInt(args[++i], 10);
      if (isNaN(value) || value < 1 || value > LEVELS.length) {
        console.error('Mission invalide. Choisis un nombre entre 1 et ' + LEVELS.length + '.');
        process.exit(1);
      }
      mission = value - 1;
    } else if (arg === '--no-color') {
      /* déjà pris en compte par USE_COLOR */
    } else {
      console.error('Option inconnue : ' + arg);
      printUsage();
      process.exit(1);
    }
  }

  return { mission: mission, sandbox: sandbox, reset: reset };
}

function init() {
  const options = parseArgs();

  if (options.reset) {
    try { fs.unlinkSync(SAVE_FILE); } catch (e) { /* absent */ }
  }

  const saved = options.reset ? null : loadSave();
  if (saved) {
    state.level = saved.level;
    state.completed = saved.completed;
  }

  printBanner();

  if (options.sandbox) {
    startSandbox();
  } else {
    let index = options.mission;
    if (index === null && saved) {
      const first = LEVELS.findIndex(function (level) {
        return state.completed.indexOf(level.id) === -1;
      });
      index = first === -1 ? 0 : first;
    }
    if (index === null) index = 0;
    startMission(index);
    if (saved && saved.completed.length) {
      console.log('  ' + dim('Progression restaurée : ' + saved.completed.length + ' / ' +
        LEVELS.length + ' missions terminées.'));
      console.log('');
    }
  }

  rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: process.stdin.isTTY,
    historySize: 100
  });
  rl.on('line', onLine);
  rl.on('SIGINT', function () {
    console.log('');
    save();
    console.log('  ' + green('À bientôt !'));
    process.exit(0);
  });
  rl.on('close', function () {
    save();
  });

  prompt();
}

init();
