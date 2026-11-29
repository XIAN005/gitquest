/*
 * GitQuest — logique du jeu
 */
(function () {
  'use strict';

  var data = window.GitQuestLevels;
  var LEVELS = data.levels;
  var SANDBOX = data.sandbox;
  var CHEAT = data.cheatSheet;
  var STORAGE_KEY = 'gitquest.save.v1';
  var XP_PER_LEVEL = 100;
  var PALETTE = ['#58a6ff', '#3fb950', '#d29922', '#bc8cff', '#f85149', '#39c5cf', '#f778ba', '#e3b341'];

  var engine = new GitEngine();
  var state = { level: 0, xp: 0, completed: [], finished: false };
  var sandboxMode = false;
  var ctx = { history: [] };
  var cmdHistory = [];
  var cmdIndex = 0;
  var toastTimer = null;
  var lastFocused = null;
  var modalClosable = true;

  var el = {};

  /* ------------------------------------------------------------ utilitaires */

  function $(id) {
    return document.getElementById(id);
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function colorFor(lane) {
    return PALETTE[lane % PALETTE.length];
  }

  function currentLevel() {
    return sandboxMode ? SANDBOX : LEVELS[state.level];
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var saved = JSON.parse(raw);
      if (!saved || !Array.isArray(saved.completed)) return null;
      var validIds = saved.completed.filter(function (id) {
        return LEVELS.some(function (l) { return l.id === id; });
      });
      var level = typeof saved.level === 'number' ? saved.level : 0;
      return {
        level: Math.max(0, Math.min(level, LEVELS.length - 1)),
        xp: validIds.length * XP_PER_LEVEL,
        completed: validIds,
        finished: !!saved.finished || validIds.length >= LEVELS.length
      };
    } catch (e) {
      return null;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        level: state.level,
        xp: state.completed.length * XP_PER_LEVEL,
        completed: state.completed,
        finished: state.finished
      }));
    } catch (e) { /* stockage indisponible : le jeu reste jouable */ }
  }

  /* --------------------------------------------------------------- terminal */

  function pushLine(text, cls) {
    var div = document.createElement('div');
    div.className = 'term-line ' + (cls || 'ln-out');
    div.textContent = text === '' ? '\u00a0' : text;
    el.terminal.appendChild(div);
  }

  function appendLines(lines) {
    (lines || []).forEach(function (item) {
      var raw = String(item.text == null ? '' : item.text);
      var cls = 'ln-' + (item.cls || 'out');
      if (item.cls === 'diff') {
        raw.split('\n').forEach(function (part) {
          var c = 'ln-diff';
          if (part.indexOf('diff --git') === 0 || part.indexOf('--- ') === 0 || part.indexOf('+++ ') === 0) {
            c = 'ln-diff ln-meta';
          } else if (part.indexOf('@@') === 0) {
            c = 'ln-diff ln-hunk';
          } else if (part.charAt(0) === '+') {
            c = 'ln-diff ln-add';
          } else if (part.charAt(0) === '-') {
            c = 'ln-diff ln-del';
          }
          pushLine(part, c);
        });
      } else {
        raw.split('\n').forEach(function (part) { pushLine(part, cls); });
      }
    });
  }

  function echoCommand(cmd) {
    var div = document.createElement('div');
    div.className = 'term-line';
    div.innerHTML = '<span class="cmd-prompt">~/recipe-book</span> ' +
      '<span class="cmd-branch">(' + esc(engine.head) + ')</span> ' +
      '<span class="cmd-prompt">$</span> ' +
      '<span class="cmd-text">' + esc(cmd) + '</span>';
    el.terminal.appendChild(div);
  }

  function scrollTerminal() {
    el.terminal.scrollTop = el.terminal.scrollHeight;
  }

  function clearTerminal() {
    el.terminal.innerHTML = '';
  }

  function printIntro(level, free) {
    appendLines([
      { text: '', cls: 'out' },
      {
        text: free ? 'MODE LIBRE — ' + level.title
          : 'MISSION ' + (state.level + 1) + ' / ' + LEVELS.length + ' — ' + level.title,
        cls: 'head'
      },
      { text: level.objective, cls: 'out' },
      { text: '', cls: 'out' },
      { text: 'Tape « help » pour la liste des commandes.', cls: 'muted' }
    ]);
    if (!free) {
      appendLines([{ text: 'Les commandes agissent sur le dépôt virtuel ~/recipe-book.', cls: 'muted' }]);
    }
  }

  /* ---------------------------------------------------------------- niveaux */

  function startLevel(index, options) {
    options = options || {};
    sandboxMode = false;
    state.level = Math.max(0, Math.min(index, LEVELS.length - 1));
    var level = LEVELS[state.level];

    engine.reset();
    try {
      level.setup(engine);
    } catch (e) {
      console.error('Erreur de préparation du niveau', e);
    }
    ctx = { history: [] };
    cmdIndex = cmdHistory.length;

    clearTerminal();
    printIntro(level, false);
    renderMission(level);
    hideHint();
    el.successBox.hidden = state.completed.indexOf(level.id) === -1;
    updateSandboxButton();
    renderAll();
    saveState();
    if (!options.silent) el.termInput.focus();
  }

  function startSandbox() {
    sandboxMode = true;
    engine.reset();
    try {
      SANDBOX.setup(engine);
    } catch (e) {
      console.error('Erreur de préparation du bac à sable', e);
    }
    ctx = { history: [] };
    cmdIndex = cmdHistory.length;

    clearTerminal();
    printIntro(SANDBOX, true);
    renderMission(SANDBOX);
    hideHint();
    el.successBox.hidden = true;
    updateSandboxButton();
    renderAll();
    el.termInput.focus();
  }

  function exitSandbox() {
    startLevel(state.level);
    toast('Retour à la mission ' + (state.level + 1));
  }

  function renderMission(level) {
    el.missionBadge.textContent = sandboxMode ? 'Bac à sable' : 'Mission ' + (state.level + 1);
    el.missionTheme.textContent = sandboxMode ? 'Libre' : (level.theme || 'Bases');
    el.missionTheme.className = 'badge badge-theme theme-' +
      String(level.theme || 'bases').toLowerCase().replace(/[^a-z]+/g, '-');
    el.missionXp.textContent = sandboxMode ? 'Mode libre' : '+' + XP_PER_LEVEL + ' XP';
    el.missionTitle.textContent = level.title;
    el.missionStory.textContent = level.story;
    el.missionObjective.textContent = level.objective;
    el.hintBox.textContent = level.hint;
    el.solutionBtn.hidden = sandboxMode;
    el.successLesson.textContent = level.lesson;
    el.nextBtn.textContent = state.completed.length >= LEVELS.length
      ? 'Voir le bilan 🎉'
      : 'Mission suivante →';
  }

  function evaluateLevel() {
    if (sandboxMode) return;
    var level = LEVELS[state.level];
    if (!level || state.completed.indexOf(level.id) !== -1) return;
    var passed = false;
    try {
      passed = !!level.check(engine, ctx);
    } catch (e) {
      console.error('Erreur de vérification du niveau', e);
    }
    if (passed) completeLevel(level);
  }

  function completeLevel(level) {
    if (state.completed.indexOf(level.id) !== -1) return;
    state.completed.push(level.id);
    state.xp = state.completed.length * XP_PER_LEVEL;
    if (state.completed.length >= LEVELS.length) state.finished = true;

    el.successLesson.textContent = level.lesson;
    el.nextBtn.textContent = state.completed.length >= LEVELS.length
      ? 'Voir le bilan 🎉'
      : 'Mission suivante →';
    el.successBox.hidden = false;
    renderAll();
    saveState();
    toast('Mission réussie ! +' + XP_PER_LEVEL + ' XP', 'success');
  }

  function nextLevel() {
    if (state.completed.length >= LEVELS.length) {
      showEndModal();
      return;
    }
    if (state.level >= LEVELS.length - 1) {
      showEndModal();
      return;
    }
    startLevel(state.level + 1);
  }

  /* ------------------------------------------------------------------ rendu */

  function renderAll() {
    renderGraph();
    renderFiles();
    renderGithub();
    updatePrompt();
    updateProgress();
  }

  function updateProgress() {
    var total = LEVELS.length;
    var done = state.completed.length;
    var pct = Math.round((done / total) * 100);
    el.progressBar.style.width = pct + '%';
    el.progressPercent.textContent = pct + ' %';
    el.progressText.textContent = sandboxMode
      ? 'Mode libre — progression : ' + done + ' / ' + total
      : 'Mission ' + (state.level + 1) + ' / ' + total + ' · ' + done + ' terminée' + (done > 1 ? 's' : '');
    el.xpValue.textContent = done * XP_PER_LEVEL;
  }

  function updatePrompt() {
    el.promptBranch.textContent = engine.initialized ? engine.head : 'main';
  }

  function updateSandboxButton() {
    el.sandboxBtn.textContent = sandboxMode ? 'Quitter le bac à sable' : 'Bac à sable';
    el.sandboxBtn.classList.toggle('active', sandboxMode);
  }

  function renderGraph() {
    var g = engine.getGraph();
    var scrollTop = el.graph.scrollTop;

    if (!engine.initialized) {
      el.graph.innerHTML = '<div class="graph-empty">Dépôt non initialisé.<br>Lance <code>git init</code> pour commencer.</div>';
      el.branchList.innerHTML = '';
      return;
    }
    if (!g.commits.length) {
      el.graph.innerHTML = '<div class="graph-empty">Aucun commit pour l\'instant.<br>Le premier commit fera apparaître le graphe.</div>';
      renderBranchChips(g, {});
      return;
    }

    var byId = {};
    g.commits.forEach(function (c) { byId[c.id] = c; });

    var laneOf = {};
    var laneCount = 0;
    var order = g.branches.slice().sort(function (a, b) {
      if (a.name === g.head) return -1;
      if (b.name === g.head) return 1;
      return a.name.localeCompare(b.name);
    });
    order.forEach(function (b) {
      if (!b.id || !byId[b.id] || laneOf[b.id] !== undefined) return;
      var stack = [b.id];
      var touched = false;
      while (stack.length) {
        var id = stack.pop();
        if (!id || !byId[id] || laneOf[id] !== undefined) continue;
        laneOf[id] = laneCount;
        touched = true;
        byId[id].parents.forEach(function (p) { stack.push(p); });
      }
      if (touched) laneCount++;
    });
    Object.keys(byId).forEach(function (id) {
      if (laneOf[id] === undefined) laneOf[id] = 0;
    });

    var row = {};
    g.commits.forEach(function (c, i) { row[c.id] = i; });

    var step = 46;
    var width = Math.max(235, 30 + Math.max(1, laneCount) * 54 + 160);
    var height = 34 + (g.commits.length - 1) * step + 26;
    function x(lane) { return 24 + lane * 54; }
    function y(index) { return 26 + index * step; }

    var svg = '<svg viewBox="0 0 ' + width + ' ' + height + '" width="100%" height="' +
      height + '" role="img" aria-label="Graphe des commits">';

    g.commits.forEach(function (c) {
      var ci = row[c.id];
      var cx = x(laneOf[c.id]);
      var cy = y(ci);
      var stroke = colorFor(laneOf[c.id]);
      c.parents.forEach(function (pid) {
        var pi = row[pid];
        if (pi === undefined) return;
        var px = x(laneOf[pid]);
        var py = y(pi);
        var d;
        if (cx === px) {
          d = 'M' + cx + ' ' + (cy + 8) + ' L' + px + ' ' + (py - 8);
        } else {
          d = 'M' + cx + ' ' + (cy + 8) + ' C' + cx + ' ' + (cy + 20) + ', ' +
            px + ' ' + (py - 20) + ', ' + px + ' ' + (py - 8);
        }
        svg += '<path d="' + d + '" fill="none" stroke="' + stroke +
          '" stroke-opacity="0.55" stroke-width="2"/>';
      });
    });

    g.commits.forEach(function (c) {
      var ci = row[c.id];
      var cx = x(laneOf[c.id]);
      var cy = y(ci);
      var color = colorFor(laneOf[c.id]);
      var isHead = c.id === g.headId;
      var title = esc(c.short + ' — ' + c.message);
      if (isHead) {
        svg += '<circle cx="' + cx + '" cy="' + cy + '" r="11" fill="none" stroke="#bc8cff" ' +
          'stroke-width="1.5" stroke-dasharray="2 3"/>';
      }
      svg += '<circle cx="' + cx + '" cy="' + cy + '" r="7" fill="#0f141b" stroke="' + color +
        '" stroke-width="3"><title>' + title + '</title></circle>';
      if (isHead) {
        svg += '<text x="' + (cx + 16) + '" y="' + (cy + 3.5) + '" class="graph-node-label" ' +
          'fill="#d2a8ff" font-family="ui-monospace, monospace" font-size="9">HEAD</text>';
      } else {
        svg += '<text x="' + (cx + 16) + '" y="' + (cy + 3.5) + '" class="graph-node-label" ' +
          'font-family="ui-monospace, monospace" font-size="9">' + esc(c.short) + '</text>';
      }
    });

    svg += '</svg>';
    el.graph.innerHTML = svg;
    el.graph.scrollTop = scrollTop;
    renderBranchChips(g, laneOf);
  }

  function renderBranchChips(g, laneOf) {
    var html = '';
    g.branches.forEach(function (b) {
      var lane = b.id ? laneOf[b.id] : undefined;
      var color = lane === undefined ? '#6e7681' : colorFor(lane);
      html += '<button type="button" class="branch-chip' + (b.name === g.head ? ' is-head' : '') +
        '" data-branch="' + esc(b.name) + '" title="' +
        (b.id ? esc(b.name + ' → ' + b.id.slice(0, 7)) : 'Aucun commit') + '">' +
        '<span class="chip-dot" style="background:' + color + '"></span>' +
        esc(b.name) + (b.name === g.head ? ' ←' : '') + '</button>';
    });
    (g.remotes || []).forEach(function (r) {
      html += '<button type="button" class="branch-chip remote" data-cmd="git log --all --oneline" ' +
        'title="Branche distante simulée">' +
        '<span class="chip-dot chip-remote"></span>↗ ' + esc(r.name) + '</button>';
    });
    el.branchList.innerHTML = html;
  }

  function renderFiles() {
    var s = engine.statusInfo();
    var stagedMap = {};
    var unstagedMap = {};
    s.staged.forEach(function (f) { stagedMap[f.path] = f.type; });
    s.unstaged.forEach(function (f) { unstagedMap[f.path] = f.type; });

    var paths = {};
    engine.getFiles().forEach(function (p) { paths[p] = true; });
    s.staged.forEach(function (f) { paths[f.path] = true; });
    s.unstaged.forEach(function (f) { paths[f.path] = true; });
    var list = Object.keys(paths).sort();

    if (!list.length) {
      el.fileList.innerHTML = '<li class="compact-empty">Aucun fichier.</li>';
      return;
    }

    var html = '';
    list.forEach(function (p) {
      var staged = stagedMap[p];
      var unstaged = unstagedMap[p];
      var untracked = s.untracked.indexOf(p) !== -1;
      var letters = '';
      var cls = '';
      var title = 'Suivi, inchangé';

      if (staged) {
        letters += staged === 'new' ? 'A' : staged === 'deleted' ? 'D' : 'M';
        cls = 'staged';
        title = staged === 'new' ? 'Nouveau, indexé'
          : staged === 'deleted' ? 'Supprimé, indexé' : 'Modifié, indexé';
      }
      if (unstaged) {
        letters += unstaged === 'deleted' ? 'D' : 'M';
        if (!cls) {
          cls = 'unstaged';
          title = unstaged === 'deleted' ? 'Supprimé, non indexé' : 'Modifié, non indexé';
        } else {
          title += ' + non indexé';
        }
      }
      if (untracked) {
        letters = 'U';
        cls = 'untracked';
        title = 'Non suivi';
      }

      html += '<li class="file-row" title="' + esc(title) + '">' +
        '<span class="file-status ' + cls + '">' + esc(letters) + '</span>' +
        '<span class="file-name">' + esc(p) + '</span></li>';
    });
    el.fileList.innerHTML = html;
  }

  function renderGithub() {
    var remote = engine.remotes.origin;
    var source = engine.cloneSource;

    if (!remote && !engine.initialized && source) {
      el.githubState.textContent = 'à cloner';
      el.githubState.className = 'gh-state gh-clone';
      el.githubBody.innerHTML =
        '<p class="gh-empty">Un dépôt t\'attend sur GitHub.</p>' +
        '<button type="button" class="gh-command" data-cmd="git clone ' + esc(source.url) + '">' +
        '<span>git clone</span>' + esc(source.url) + '</button>';
      return;
    }

    if (!remote) {
      el.githubState.textContent = 'hors ligne';
      el.githubState.className = 'gh-state';
      el.githubBody.innerHTML =
        '<p class="gh-empty">Aucun dépôt distant configuré.</p>' +
        '<button type="button" class="gh-command" data-cmd="git remote add origin https://github.com/joueur/recipe-book.git">' +
        '<span>git remote add origin</span>…</button>';
      return;
    }

    el.githubState.textContent = 'connecté';
    el.githubState.className = 'gh-state gh-online';

    var repo = engine.githubRepoName();
    var localId = engine.currentCommitId();
    var upstream = engine.upstream[engine.head];
    var ab = null;
    if (localId && upstream && engine.remoteRefs[upstream]) {
      ab = engine.aheadBehind(localId, engine.remoteRefs[upstream]);
    }

    var html = '<div class="gh-repo"><span class="gh-repo-icon" aria-hidden="true">◉</span>' +
      '<div><strong>' + esc(repo) + '</strong>' +
      '<span class="gh-url">' + esc(remote.url.replace(/^https?:\/\//, '')) + '</span></div></div>';

    if (ab) {
      var sync = !ab.ahead && !ab.behind
        ? '<span class="gh-sync is-clean">à jour</span>'
        : '<span class="gh-sync is-behind">' +
          (ab.ahead ? '↑ ' + ab.ahead : '') +
          (ab.ahead && ab.behind ? ' · ' : '') +
          (ab.behind ? '↓ ' + ab.behind : '') + '</span>';
      html += '<div class="gh-line"><span>' + esc(engine.head) + ' → ' + esc(upstream) + '</span>' +
        sync + '</div>';
    } else {
      html += '<div class="gh-line"><span>Branche ' + esc(engine.head) + '</span>' +
        '<span class="gh-sync is-muted">pas de suivi</span></div>';
    }

    var remoteBranches = Object.keys(remote.branches).sort();
    if (remoteBranches.length) {
      html += '<div class="gh-branches">';
      remoteBranches.forEach(function (branch) {
        html += '<button type="button" class="gh-branch" data-cmd="git log --all --oneline" ' +
          'title="Voir les commits de ' + esc(branch) + '">' +
          '<span class="gh-branch-icon" aria-hidden="true">↗</span>origin/' + esc(branch) +
          '</button>';
      });
      html += '</div>';
    }

    var prs = engine.github.pullRequests;
    if (prs.length) {
      html += '<div class="gh-prs"><h4>Pull requests</h4>';
      prs.forEach(function (pr) {
        var stateLabel = pr.state === 'open' ? 'ouverte'
          : pr.state === 'merged' ? 'fusionnée' : 'fermée';
        html += '<button type="button" class="gh-pr is-' + esc(pr.state) + '" ' +
          'data-cmd="gh pr view ' + pr.number + '" title="' + esc(pr.title) + '">' +
          '<span class="gh-pr-num">#' + pr.number + '</span>' +
          '<span class="gh-pr-title">' + esc(pr.title) + '</span>' +
          '<span class="gh-pr-state">' + stateLabel + '</span></button>';
      });
      html += '</div>';
    }

    el.githubBody.innerHTML = html;
  }

  /* -------------------------------------------------------------- commandes */

  function submitCommand(ev) {
    ev.preventDefault();
    var raw = el.termInput.value.trim();
    if (!raw) return;

    el.termInput.value = '';
    cmdHistory.push(raw);
    cmdIndex = cmdHistory.length;

    echoCommand(raw);
    var result = engine.run(raw);
    if (result.clear) {
      clearTerminal();
    } else {
      appendLines(result.lines);
    }

    if (!sandboxMode) ctx.history.push(raw);
    evaluateLevel();
    renderAll();
    scrollTerminal();
    el.termInput.focus();
  }

  function insertCommand(cmd) {
    el.termInput.value = cmd;
    el.termInput.focus();
    var lt = cmd.indexOf('<');
    var gt = cmd.indexOf('>', lt);
    if (lt >= 0 && gt > lt) {
      el.termInput.setSelectionRange(lt, gt + 1);
    } else {
      el.termInput.setSelectionRange(cmd.length, cmd.length);
    }
  }

  function commonPrefix(a, b) {
    var n = Math.min(a.length, b.length);
    var i = 0;
    while (i < n && a.charAt(i) === b.charAt(i)) i++;
    return a.slice(0, i);
  }

  function completeInput() {
    var value = el.termInput.value;
    var caret = el.termInput.selectionStart;
    var left = value.slice(0, caret);
    var tokens = left.split(/\s+/);
    var partial = tokens[tokens.length - 1] || '';
    var candidates = [];

    if (tokens.length <= 1) {
      candidates = ['git', 'gh', 'help', 'clear', 'ls', 'cat', 'edit', 'append'].filter(function (c) {
        return c.indexOf(partial) === 0;
      });
    } else if (tokens[0] === 'git') {
      var subs = ['init', 'status', 'add', 'commit', 'log', 'diff', 'branch', 'switch',
        'checkout', 'merge', 'reset', 'restore', 'rm', 'show', 'remote', 'push', 'pull',
        'fetch', 'clone', 'help'];
      if (tokens.length === 2) {
        candidates = subs.filter(function (c) { return c.indexOf(partial) === 0; });
      } else {
        var sub = tokens[1];
        var files = engine.getFiles();
        var branches = engine.getBranches().map(function (b) { return b.name; });
        if (sub === 'switch' || sub === 'checkout' || sub === 'merge' || sub === 'branch' ||
            sub === 'push' || sub === 'pull') {
          candidates = branches.concat(files);
        } else if (sub === 'add' || sub === 'restore' || sub === 'rm' || sub === 'diff' || sub === 'show') {
          candidates = files.concat(branches);
        } else if (sub === 'reset') {
          candidates = ['HEAD', 'HEAD~1', 'HEAD~2'].concat(branches);
        } else if (sub === 'remote') {
          candidates = ['add', 'remove', '-v'];
        }
        candidates = candidates.filter(function (c) { return c.indexOf(partial) === 0; });
      }
    } else if (tokens[0] === 'gh') {
      if (tokens.length === 2) {
        candidates = ['repo', 'pr', 'help'].filter(function (c) { return c.indexOf(partial) === 0; });
      } else if (tokens[1] === 'pr' && tokens.length === 3) {
        candidates = ['create', 'list', 'view', 'merge', 'close'].filter(function (c) {
          return c.indexOf(partial) === 0;
        });
      }
    } else if (tokens[0] === 'cat' || tokens[0] === 'edit' || tokens[0] === 'append') {
      candidates = engine.getFiles().filter(function (c) { return c.indexOf(partial) === 0; });
    }

    candidates = candidates.filter(function (c, i, arr) { return arr.indexOf(c) === i; });
    if (!candidates.length) return;

    var replacement = null;
    if (candidates.length === 1) {
      replacement = candidates[0];
    } else {
      var prefix = candidates.reduce(commonPrefix);
      if (prefix.length > partial.length) replacement = prefix;
    }

    if (replacement !== null) {
      var before = left.slice(0, left.length - partial.length);
      el.termInput.value = before + replacement + value.slice(caret);
      var pos = before.length + replacement.length;
      el.termInput.setSelectionRange(pos, pos);
    } else {
      appendLines([{ text: candidates.join('   '), cls: 'muted' }]);
      scrollTerminal();
    }
  }

  function onInputKeydown(ev) {
    if (ev.key === 'Tab') {
      ev.preventDefault();
      completeInput();
      return;
    }
    if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (!cmdHistory.length) return;
      cmdIndex = Math.max(0, cmdIndex - 1);
      el.termInput.value = cmdHistory[cmdIndex] || '';
      el.termInput.setSelectionRange(el.termInput.value.length, el.termInput.value.length);
      return;
    }
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      cmdIndex = Math.min(cmdHistory.length, cmdIndex + 1);
      el.termInput.value = cmdIndex >= cmdHistory.length ? '' : cmdHistory[cmdIndex];
      el.termInput.setSelectionRange(el.termInput.value.length, el.termInput.value.length);
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'l') {
      ev.preventDefault();
      clearTerminal();
      el.termInput.focus();
    }
  }

  /* --------------------------------------------------------- aide-mémoire */

  function buildCheatSheet() {
    var html = '';
    CHEAT.forEach(function (group) {
      html += '<div class="cheat-group"><h4>' + esc(group.title) + '</h4>';
      group.items.forEach(function (item) {
        html += '<button type="button" class="cheat-item" data-cmd="' + esc(item.cmd) + '">' +
          '<code>' + esc(item.cmd) + '</code><span>' + esc(item.desc) + '</span></button>';
      });
      html += '</div>';
    });
    el.cheatBody.innerHTML = html;
  }

  function hideHint() {
    el.hintBox.hidden = true;
  }

  /* ------------------------------------------------------------------ modales */

  function openModal(html, closable) {
    lastFocused = document.activeElement;
    modalClosable = closable !== false;
    el.modal.innerHTML = html;
    el.modalBackdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    var focusTarget = el.modal.querySelector('.btn-primary, .btn, button');
    if (focusTarget) focusTarget.focus();
  }

  function closeModal() {
    el.modalBackdrop.hidden = true;
    el.modal.innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  function showWelcome() {
    var hasSave = state.completed.length > 0 || state.level > 0;
    var label = hasSave ? 'Reprendre la mission ' + (state.level + 1) : 'Commencer la mission 1';
    openModal(
      '<button class="modal-close" type="button" data-close aria-label="Fermer">✕</button>' +
      '<div class="eyebrow">Bienvenue dans GitQuest</div>' +
      '<h2>Apprends Git et GitHub en jouant.</h2>' +
      '<p>Seize missions pour passer de « c\'est quoi un commit ? » à « je publie une ' +
      'pull request sur GitHub ». Tout se passe dans un terminal simulé, sans rien installer.</p>' +
      '<div class="modal-cards">' +
      '<div class="modal-card"><span class="mc-icon">⌨️</span><strong>Un vrai terminal</strong>' +
      '<span>git init, add, commit, branch, merge… les vraies commandes.</span></div>' +
      '<div class="modal-card"><span class="mc-icon">🐙</span><strong>GitHub inclus</strong>' +
      '<span>remote, push, pull, clone et pull requests, sans compte.</span></div>' +
      '<div class="modal-card"><span class="mc-icon">🌿</span><strong>Un graphe vivant</strong>' +
      '<span>Visualise les commits, les branches et les fusions.</span></div>' +
      '</div>' +
      '<div class="modal-note">💡 Rien n\'est envoyé sur Internet et rien n\'est installé : ' +
      'le dépôt ~/recipe-book et son GitHub fictif vivent dans ton navigateur.</div>' +
      '<div class="modal-actions">' +
      (hasSave ? '<button class="btn btn-ghost" type="button" data-action="new-game">Nouvelle partie</button>' : '') +
      '<button class="btn btn-primary" type="button" data-action="start">' + label + '</button>' +
      '</div>'
    );
  }

  function showHelp() {
    openModal(
      '<button class="modal-close" type="button" data-close aria-label="Fermer">✕</button>' +
      '<div class="eyebrow">Aide</div>' +
      '<h2>Comment jouer</h2>' +
      '<p>Écris une commande dans le terminal et valide avec <kbd>Entrée</kbd>. ' +
      'La mission est validée automatiquement dès que le dépôt est dans l\'état demandé. ' +
      'Tu peux toujours demander un indice, ou révéler la solution.</p>' +
      '<div class="kbd-grid">' +
      '<div><span>Compléter une commande</span><span><kbd>Tab</kbd></span></div>' +
      '<div><span>Historique</span><span><kbd>↑</kbd> <kbd>↓</kbd></span></div>' +
      '<div><span>Nettoyer le terminal</span><span><kbd>Ctrl</kbd>+<kbd>L</kbd></span></div>' +
      '<div><span>Fermer une fenêtre</span><span><kbd>Échap</kbd></span></div>' +
      '</div>' +
      '<h3 style="font-size:13px;margin:18px 0 6px;color:var(--text)">Les trois zones de Git</h3>' +
      '<p><strong>Copie de travail</strong> → tes fichiers. <strong>Index</strong> → ce qui ' +
      'part dans le prochain commit. <strong>Dépôt</strong> → l\'historique des commits. ' +
      '<code>git status</code> montre en permanence la frontière entre les trois.</p>' +
      '<h3 style="font-size:13px;margin:18px 0 6px;color:var(--text)">GitHub et les remotes</h3>' +
      '<p><code>git remote add origin &lt;url&gt;</code> relie ton dépôt à un serveur. ' +
      '<code>git push -u origin main</code> publie, <code>git pull</code> récupère, ' +
      '<code>git clone</code> copie un projet existant. Les commandes <code>gh pr</code> ' +
      'simulent les pull requests : <code>gh pr create</code>, <code>gh pr merge 1</code>.</p>' +
      '<h3 style="font-size:13px;margin:18px 0 6px;color:var(--text)">Commandes du simulateur</h3>' +
      '<p><code>edit fichier "contenu"</code> remplace un fichier (<code>\\n</code> pour un saut ' +
      'de ligne), <code>append fichier "texte"</code> ajoute à la fin, <code>cat</code> lit, ' +
      '<code>ls</code> liste. Dans la vraie vie, tu utiliserais ton éditeur de texte.</p>' +
      '<div class="modal-actions"><button class="btn btn-primary" type="button" data-close>Compris</button></div>'
    );
  }

  function showSolution() {
    var level = currentLevel();
    if (!level.solution.length) {
      toast('Ce mode est libre : il n\'y a pas de solution unique.');
      return;
    }
    var html = '<button class="modal-close" type="button" data-close aria-label="Fermer">✕</button>' +
      '<div class="eyebrow">Solution</div>' +
      '<h2>' + esc(level.title) + '</h2>' +
      '<p>Essaie d\'abord par toi-même : la solution n\'est qu\'une des façons de faire.</p>' +
      '<div class="cmd-list">';
    level.solution.forEach(function (cmd, i) {
      html += '<div class="cmd-item"><span class="cmd-index">' + (i + 1) + '</span>' +
        '<code class="cmd-code">' + esc(cmd) + '</code>' +
        '<button class="copy-btn" type="button" data-copy="' + esc(cmd) + '">copier</button></div>';
    });
    html += '</div><div class="modal-actions">' +
      '<button class="btn btn-ghost" type="button" data-close>Je réessaie</button>' +
      '<button class="btn btn-primary" type="button" data-close>Fermer</button></div>';
    openModal(html);
  }

  function showEndModal() {
    var dots = '';
    LEVELS.forEach(function (l, i) {
      var done = state.completed.indexOf(l.id) !== -1;
      dots += '<span class="level-dot ' + (done ? 'done' : '') + '" title="' +
        esc(l.title) + '">' + (done ? '✓' : (i + 1)) + '</span>';
    });
    openModal(
      '<button class="modal-close" type="button" data-close aria-label="Fermer">✕</button>' +
      '<div class="eyebrow">Parcours terminé</div>' +
      '<h2>Bravo, tu parles Git et GitHub !</h2>' +
      '<p>Tu as traversé les ' + LEVELS.length + ' missions et gagné ' +
      (state.completed.length * XP_PER_LEVEL) + ' XP. Tu sais maintenant créer un dépôt, ' +
      'valider des changements, naviguer entre branches, fusionner, réparer, publier sur ' +
      'GitHub et ouvrir une pull request.</p>' +
      '<div class="level-dots">' + dots + '</div>' +
      '<div class="modal-cards">' +
      '<div class="modal-card"><span class="mc-icon">🧱</span><strong>Les bases</strong>' +
      '<span>init, status, add, commit, log, diff</span></div>' +
      '<div class="modal-card"><span class="mc-icon">🌿</span><strong>Les branches</strong>' +
      '<span>branch, switch, merge, conflits, reset</span></div>' +
      '<div class="modal-card"><span class="mc-icon">🐙</span><strong>GitHub</strong>' +
      '<span>remote, push, pull, clone, pull requests</span></div>' +
      '</div>' +
      '<div class="modal-note">La suite ? Publie un vrai projet sur GitHub, essaie ' +
      '<code>git rebase</code>, et garde <code>git status</code> comme réflexe. ' +
      'Le jeu existe aussi en version 100 % terminal : <code>npm run play</code>.</div>' +
      '<div class="modal-actions">' +
      '<button class="btn btn-ghost" type="button" data-action="replay">Rejouer</button>' +
      '<button class="btn btn-primary" type="button" data-action="goto-sandbox">Explorer le bac à sable</button>' +
      '</div>'
    );
  }

  function showResetConfirm() {
    openModal(
      '<button class="modal-close" type="button" data-close aria-label="Fermer">✕</button>' +
      '<div class="eyebrow">Recommencer</div>' +
      '<h2>Effacer la progression ?</h2>' +
      '<p>Toutes les missions terminées et les points XP seront perdus. ' +
      'Le dépôt virtuel sera recréé au début de l\'aventure.</p>' +
      '<div class="modal-actions">' +
      '<button class="btn btn-ghost" type="button" data-close>Annuler</button>' +
      '<button class="btn btn-primary" type="button" data-action="reset-confirm">Tout effacer</button>' +
      '</div>'
    );
  }

  function resetGame() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    state = { level: 0, xp: 0, completed: [], finished: false };
    sandboxMode = false;
    cmdHistory = [];
    cmdIndex = 0;
    closeModal();
    startLevel(0);
    toast('Nouvelle partie ! Bon courage.', 'success');
  }

  /* ------------------------------------------------------------------ divers */

  function toast(message, type) {
    window.clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.className = 'toast' + (type ? ' ' + type : '');
    el.toast.hidden = false;
    toastTimer = window.setTimeout(function () { el.toast.hidden = true; }, 2800);
  }

  function copyText(text) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        toast('Commande copiée', 'success');
      } catch (e) {
        toast('Impossible de copier automatiquement');
      }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast('Commande copiée', 'success');
      }).catch(fallback);
    } else {
      fallback();
    }
  }

  function onModalClick(ev) {
    var close = ev.target.closest('[data-close]');
    if (close) { closeModal(); return; }

    var copy = ev.target.closest('[data-copy]');
    if (copy) { copyText(copy.getAttribute('data-copy')); return; }

    var actionEl = ev.target.closest('[data-action]');
    if (!actionEl) return;
    var action = actionEl.getAttribute('data-action');

    if (action === 'start') {
      closeModal();
      el.termInput.focus();
    } else if (action === 'new-game') {
      resetGame();
    } else if (action === 'replay') {
      resetGame();
    } else if (action === 'reset-confirm') {
      resetGame();
    } else if (action === 'goto-sandbox') {
      closeModal();
      startSandbox();
    }
  }

  /* -------------------------------------------------------------------- init */

  function cacheElements() {
    el.terminal = $('terminal');
    el.termForm = $('termForm');
    el.termInput = $('termInput');
    el.missionBadge = $('missionBadge');
    el.missionTheme = $('missionTheme');
    el.missionXp = $('missionXp');
    el.missionTitle = $('missionTitle');
    el.missionStory = $('missionStory');
    el.missionObjective = $('missionObjective');
    el.hintBtn = $('hintBtn');
    el.hintBox = $('hintBox');
    el.solutionBtn = $('solutionBtn');
    el.successBox = $('successBox');
    el.successLesson = $('successLesson');
    el.nextBtn = $('nextBtn');
    el.cheatBody = $('cheatBody');
    el.progressText = $('progressText');
    el.progressPercent = $('progressPercent');
    el.progressBar = $('progressBar');
    el.xpValue = $('xpValue');
    el.graph = $('graph');
    el.branchList = $('branchList');
    el.fileList = $('fileList');
    el.githubBody = $('githubBody');
    el.githubState = $('githubState');
    el.promptBranch = $('promptBranch');
    el.clearBtn = $('clearBtn');
    el.helpBtn = $('helpBtn');
    el.resetGameBtn = $('resetGameBtn');
    el.sandboxBtn = $('sandboxBtn');
    el.modalBackdrop = $('modalBackdrop');
    el.modal = $('modal');
    el.toast = $('toast');
  }

  function bindEvents() {
    el.termForm.addEventListener('submit', submitCommand);
    el.termInput.addEventListener('keydown', onInputKeydown);

    el.hintBtn.addEventListener('click', function () {
      el.hintBox.hidden = !el.hintBox.hidden;
    });
    el.solutionBtn.addEventListener('click', showSolution);
    el.nextBtn.addEventListener('click', nextLevel);
    el.clearBtn.addEventListener('click', function () {
      clearTerminal();
      el.termInput.focus();
    });
    el.helpBtn.addEventListener('click', showHelp);
    el.resetGameBtn.addEventListener('click', showResetConfirm);

    el.sandboxBtn.addEventListener('click', function () {
      if (sandboxMode) exitSandbox();
      else startSandbox();
    });

    el.cheatBody.addEventListener('click', function (ev) {
      var item = ev.target.closest('.cheat-item');
      if (item) insertCommand(item.getAttribute('data-cmd'));
    });

    el.branchList.addEventListener('click', function (ev) {
      var chip = ev.target.closest('[data-branch]');
      if (chip) { insertCommand('git switch ' + chip.getAttribute('data-branch')); return; }
      var remoteChip = ev.target.closest('[data-cmd]');
      if (remoteChip) insertCommand(remoteChip.getAttribute('data-cmd'));
    });

    el.githubBody.addEventListener('click', function (ev) {
      var item = ev.target.closest('[data-cmd]');
      if (item) insertCommand(item.getAttribute('data-cmd'));
    });

    el.modal.addEventListener('click', onModalClick);
    el.modalBackdrop.addEventListener('click', function (ev) {
      if (ev.target === el.modalBackdrop && modalClosable) closeModal();
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !el.modalBackdrop.hidden && modalClosable) closeModal();
    });

    document.addEventListener('click', function (ev) {
      if (ev.target.closest('.terminal-panel') && !ev.target.closest('button')) {
        if (window.getSelection && String(window.getSelection()).length) return;
        el.termInput.focus();
      }
    });
  }

  function init() {
    cacheElements();
    buildCheatSheet();
    bindEvents();

    var saved = loadState();
    if (saved) state = saved;

    if (saved && !state.finished) {
      for (var i = 0; i < LEVELS.length; i++) {
        if (state.completed.indexOf(LEVELS[i].id) === -1) {
          state.level = i;
          break;
        }
      }
    }

    var startIndex = Math.min(state.level, LEVELS.length - 1);
    startLevel(startIndex, { silent: true });

    if (!saved) {
      showWelcome();
    } else if (state.finished) {
      showEndModal();
    } else {
      toast('Progression restaurée — mission ' + (state.level + 1));
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
