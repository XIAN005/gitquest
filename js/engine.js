/*
 * GitQuest — moteur Git simulé
 * Un mini-Git en JavaScript, sans dépendance, utilisable dans le navigateur
 * et dans Node (pour les tests).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GitEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var AUTHOR = 'Vous';
  var EMAIL = 'vous@exemple.fr';

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function clone(obj) {
    return Object.assign({}, obj);
  }

  function short(id) {
    return id ? id.slice(0, 7) : '';
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  var DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  var MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
    'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

  function fmtDate(ms) {
    var d = new Date(ms);
    return DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' +
      MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ' ' +
      pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' +
      pad(d.getUTCSeconds()) + ' +0000';
  }

  /* Un identifiant stable et déterministe, qui ressemble à un SHA-1. */
  function hashId(seed) {
    var out = '';
    for (var round = 0; round < 5; round++) {
      var h = 0x811c9dc5 ^ (round * 0x9e3779b9);
      for (var i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i) + round;
        h = Math.imul(h, 0x01000193);
        h ^= h >>> 13;
      }
      h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
      h ^= h >>> 13;
      out += (h >>> 0).toString(16).padStart(8, '0');
    }
    return out.slice(0, 40);
  }

  function tokenize(input) {
    var out = [];
    var cur = '';
    var quote = null;
    var started = false;
    for (var i = 0; i < input.length; i++) {
      var ch = input[i];
      if (quote) {
        if (ch === '\\' && (input[i + 1] === quote || input[i + 1] === '\\')) {
          cur += input[i + 1];
          i++;
        } else if (ch === quote) {
          quote = null;
        } else {
          cur += ch;
        }
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        started = true;
      } else if (/\s/.test(ch)) {
        if (started || cur) {
          out.push(cur);
          cur = '';
          started = false;
        }
      } else {
        cur += ch;
        started = true;
      }
    }
    if (started || cur) out.push(cur);
    return out;
  }

  function splitLines(text) {
    if (!text) return [];
    var t = text.charAt(text.length - 1) === '\n' ? text.slice(0, -1) : text;
    return t.split('\n');
  }

  /* Plus longue sous-séquence commune : produit une suite d'opérations. */
  function diffOps(aLines, bLines) {
    var n = aLines.length;
    var m = bLines.length;
    var dp = [];
    for (var i = 0; i <= n; i++) dp.push(new Int32Array(m + 1));
    for (i = n - 1; i >= 0; i--) {
      for (var j = m - 1; j >= 0; j--) {
        dp[i][j] = aLines[i] === bLines[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    var ops = [];
    i = 0;
    j = 0;
    while (i < n && j < m) {
      if (aLines[i] === bLines[j]) {
        ops.push({ t: ' ', s: aLines[i] });
        i++; j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ t: '-', s: aLines[i] });
        i++;
      } else {
        ops.push({ t: '+', s: bLines[j] });
        j++;
      }
    }
    while (i < n) ops.push({ t: '-', s: aLines[i++] });
    while (j < m) ops.push({ t: '+', s: bLines[j++] });
    return ops;
  }

  function countChanges(oldText, newText) {
    var ops = diffOps(splitLines(oldText), splitLines(newText));
    var ins = 0;
    var del = 0;
    ops.forEach(function (o) {
      if (o.t === '+') ins++;
      else if (o.t === '-') del++;
    });
    return { ins: ins, del: del };
  }

  function unifiedDiff(oldText, newText, path) {
    if (oldText === newText) return [];
    var a = splitLines(oldText);
    var b = splitLines(newText);
    var ops = diffOps(a, b);
    var changed = [];
    ops.forEach(function (o, i) {
      if (o.t !== ' ') changed.push(i);
    });
    if (!changed.length) return [];

    var lines = ['diff --git a/' + path + ' b/' + path];
    lines.push(oldText ? '--- a/' + path : '--- /dev/null');
    lines.push(newText ? '+++ b/' + path : '+++ /dev/null');

    var groups = [];
    var start = Math.max(0, changed[0] - 3);
    var end = Math.min(ops.length - 1, changed[0] + 3);
    changed.slice(1).forEach(function (idx) {
      if (idx - 3 <= end + 1) {
        end = Math.min(ops.length - 1, idx + 3);
      } else {
        groups.push([start, end]);
        start = Math.max(0, idx - 3);
        end = Math.min(ops.length - 1, idx + 3);
      }
    });
    groups.push([start, end]);

    groups.forEach(function (g) {
      var s = g[0];
      var e = g[1];
      var oldStart = 1;
      var newStart = 1;
      for (var k = 0; k < s; k++) {
        if (ops[k].t !== '+') oldStart++;
        if (ops[k].t !== '-') newStart++;
      }
      var oldLen = 0;
      var newLen = 0;
      for (k = s; k <= e; k++) {
        if (ops[k].t !== '+') oldLen++;
        if (ops[k].t !== '-') newLen++;
      }
      lines.push('@@ -' + oldStart + ',' + oldLen + ' +' + newStart + ',' + newLen + ' @@');
      for (k = s; k <= e; k++) lines.push(ops[k].t + ops[k].s);
    });
    return lines;
  }

  function applyFiles(tree, files) {
    var out = clone(tree);
    Object.keys(files || {}).forEach(function (p) {
      if (files[p] === null) delete out[p];
      else out[p] = files[p];
    });
    return out;
  }

  /*
   * Fusion à trois points de deux arbres. Retourne le nouvel arbre et la liste
   * des chemins en conflit (avec marqueurs dans l'arbre).
   */
  function mergeTrees(baseTree, headTree, targetTree, label) {
    var paths = new Set(
      Object.keys(baseTree).concat(Object.keys(headTree), Object.keys(targetTree))
    );
    var merged = {};
    var conflicts = [];
    Array.from(paths).forEach(function (p) {
      var b = has(baseTree, p) ? baseTree[p] : undefined;
      var h = has(headTree, p) ? headTree[p] : undefined;
      var t = has(targetTree, p) ? targetTree[p] : undefined;
      if (h === t) {
        merged[p] = h;
      } else if (h === b) {
        merged[p] = t;
      } else if (t === b) {
        merged[p] = h;
      } else {
        var marker = '<<<<<<< HEAD\n' + (h === undefined ? '' : h) +
          (h !== undefined && h.slice(-1) !== '\n' ? '\n' : '') +
          '=======\n' + (t === undefined ? '' : t) +
          (t !== undefined && t.slice(-1) !== '\n' ? '\n' : '') +
          '>>>>>>> ' + label + '\n';
        merged[p] = marker;
        conflicts.push(p);
      }
    });
    return { tree: merged, conflicts: conflicts };
  }

  /* Analyse très simple de --option valeur et -f. */
  function parseFlags(args) {
    var values = {};
    var flags = {};
    var positional = [];
    for (var i = 0; i < args.length; i++) {
      var a = args[i];
      if (a.indexOf('--') === 0 && a.length > 2) {
        var key = a.slice(2);
        var eq = key.indexOf('=');
        if (eq !== -1) {
          values[key.slice(0, eq)] = key.slice(eq + 1);
        } else if (args[i + 1] !== undefined && args[i + 1].charAt(0) !== '-') {
          values[key] = args[++i];
        } else {
          flags[key] = true;
        }
      } else if (a.charAt(0) === '-' && a.length > 1 && a !== '-') {
        flags[a.slice(1)] = true;
      } else {
        positional.push(a);
      }
    }
    return { values: values, flags: flags, positional: positional };
  }

  function remoteHost(url) {
    return String(url || '')
      .replace(/^https?:\/\//, '')
      .replace(/^git@([^:]+):/, '$1:');
  }

  function normalizeUrl(url) {
    return String(url || '').replace(/\.git$/, '').replace(/\/+$/, '');
  }

  var line = function (text, cls) {
    return { text: text, cls: cls || 'out' };
  };

  var err = function (text) {
    return { lines: [line(text, 'err')] };
  };

  var ok = function (text) {
    return { lines: [line(text, 'ok')] };
  };

  function GitEngine() {
    this.reset();
  }

  GitEngine.prototype.reset = function () {
    this.initialized = false;
    this.work = {};
    this.index = {};
    this.head = 'main';
    this.branches = {};
    this.commits = [];
    this.byId = {};
    this.merging = null;
    this.clock = Date.UTC(2026, 0, 5, 9, 0, 0);
    this.counter = 0;
    this.history = [];
    this.lastHead = null;

    /* Dépôts distants simulés (GitHub) */
    this.remotes = {};
    this.remoteRefs = {};
    this.upstream = {};
    this.github = { pullRequests: [], nextNumber: 1 };
    this.cloneSource = null;
  };

  /* ---------------------------------------------------------------- état */

  GitEngine.prototype.currentCommitId = function () {
    if (!this.branches[this.head]) return null;
    return this.branches[this.head];
  };

  GitEngine.prototype.currentCommit = function () {
    var id = this.currentCommitId();
    return id ? this.byId[id] : null;
  };

  GitEngine.prototype.headTree = function () {
    var c = this.currentCommit();
    return c ? c.tree : {};
  };

  GitEngine.prototype.treeOf = function (id) {
    return id && this.byId[id] ? this.byId[id].tree : {};
  };

  GitEngine.prototype.ancestors = function (id) {
    var seen = new Set();
    if (!id) return seen;
    var stack = [id];
    while (stack.length) {
      var cur = stack.pop();
      if (!cur || seen.has(cur) || !this.byId[cur]) continue;
      seen.add(cur);
      this.byId[cur].parents.forEach(function (p) { stack.push(p); });
    }
    return seen;
  };

  GitEngine.prototype.isAncestor = function (a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    return this.ancestors(b).has(a);
  };

  GitEngine.prototype.mergeBase = function (a, b) {
    if (!a || !b) return null;
    var fromA = this.ancestors(a);
    var seen = new Set();
    var queue = [b];
    while (queue.length) {
      var cur = queue.shift();
      if (!cur || seen.has(cur)) continue;
      if (fromA.has(cur)) return cur;
      seen.add(cur);
      var c = this.byId[cur];
      if (c) c.parents.forEach(function (p) { queue.push(p); });
    }
    return null;
  };

  GitEngine.prototype.reachable = function (ids) {
    var seen = new Set();
    var stack = ids.slice();
    while (stack.length) {
      var cur = stack.pop();
      if (!cur || seen.has(cur) || !this.byId[cur]) continue;
      seen.add(cur);
      this.byId[cur].parents.forEach(function (p) { stack.push(p); });
    }
    return seen;
  };

  GitEngine.prototype.currentLog = function () {
    var self = this;
    var ids = this.reachable([this.currentCommitId()].filter(Boolean));
    return Array.from(ids)
      .map(function (id) { return self.byId[id]; })
      .sort(function (a, b) { return b.time - a.time; });
  };

  GitEngine.prototype.statusInfo = function () {
    var headTree = this.headTree();
    var self = this;
    var paths = new Set(
      Object.keys(this.work).concat(Object.keys(this.index), Object.keys(headTree))
    );
    var result = { untracked: [], staged: [], unstaged: [], clean: false };

    Array.from(paths).sort().forEach(function (p) {
      var inW = has(self.work, p);
      var inI = has(self.index, p);
      var inH = has(headTree, p);
      var headVal = inH ? headTree[p] : undefined;
      var indexVal = inI ? self.index[p] : headVal;

      if (inI) {
        var val = self.index[p];
        if (!inH) result.staged.push({ path: p, type: 'new' });
        else if (val === null) result.staged.push({ path: p, type: 'deleted' });
        else if (val !== headVal) result.staged.push({ path: p, type: 'modified' });
      }

      if (inW) {
        if (!inI && !inH) {
          result.untracked.push(p);
        } else if (indexVal === null || self.work[p] !== indexVal) {
          result.unstaged.push({ path: p, type: 'modified' });
        }
      } else if (indexVal !== undefined && indexVal !== null) {
        result.unstaged.push({ path: p, type: 'deleted' });
      }
    });

    result.clean = !result.untracked.length &&
      !result.staged.length && !result.unstaged.length;
    return result;
  };

  GitEngine.prototype.getFiles = function () {
    return Object.keys(this.work).sort();
  };

  GitEngine.prototype.getBranches = function () {
    var self = this;
    return Object.keys(this.branches).sort(function (a, b) {
      if (a === self.head) return -1;
      if (b === self.head) return 1;
      return a.localeCompare(b);
    }).map(function (name) {
      return {
        name: name,
        id: self.branches[name],
        short: short(self.branches[name]),
        current: name === self.head
      };
    });
  };

  GitEngine.prototype.getGraph = function () {
    var self = this;
    var tips = Object.keys(this.branches)
      .map(function (n) { return self.branches[n]; })
      .filter(Boolean);
    Object.keys(this.remoteRefs).forEach(function (ref) {
      if (self.remoteRefs[ref]) tips.push(self.remoteRefs[ref]);
    });
    var reach = this.reachable(tips);
    var commits = Array.from(reach)
      .map(function (id) { return self.byId[id]; })
      .filter(Boolean)
      .sort(function (a, b) { return b.time - a.time; })
      .map(function (c) {
        return {
          id: c.id,
          short: short(c.id),
          message: c.message,
          parents: c.parents.slice(),
          time: c.time
        };
      });
    return {
      head: this.head,
      headId: this.currentCommitId(),
      branches: Object.keys(this.branches).map(function (name) {
        return { name: name, id: self.branches[name] };
      }),
      remotes: Object.keys(this.remoteRefs).sort().map(function (ref) {
        return { name: ref, id: self.remoteRefs[ref] };
      }),
      commits: commits
    };
  };

  /* ---------------------------------------------------------- utilitaires */

  GitEngine.prototype.addAll = function () {
    var self = this;
    var paths = new Set(
      Object.keys(this.work).concat(Object.keys(this.headTree()), Object.keys(this.index))
    );
    paths.forEach(function (p) {
      if (has(self.work, p)) self.index[p] = self.work[p];
      else self.index[p] = null;
    });
  };

  GitEngine.prototype.stageTracked = function () {
    var self = this;
    var headTree = this.headTree();
    var paths = new Set(Object.keys(headTree).concat(Object.keys(this.index)));
    paths.forEach(function (p) {
      if (has(self.work, p)) self.index[p] = self.work[p];
      else self.index[p] = null;
    });
  };

  GitEngine.prototype.matchPaths = function (arg) {
    var self = this;
    if (arg === '.' || arg === './') {
      var all = new Set(
        Object.keys(this.work).concat(Object.keys(this.headTree()), Object.keys(this.index))
      );
      return Array.from(all);
    }
    var prefix = arg.replace(/\/$/, '') + '/';
    var found = new Set();
    [Object.keys(this.work), Object.keys(this.headTree()), Object.keys(this.index)]
      .forEach(function (list) {
        list.forEach(function (p) {
          if (p === arg || p.indexOf(prefix) === 0) found.add(p);
        });
      });
    return Array.from(found);
  };

  GitEngine.prototype.applyIndex = function (baseTree, index) {
    var tree = clone(baseTree);
    var self = this;
    Object.keys(index).forEach(function (p) {
      if (index[p] === null) delete tree[p];
      else tree[p] = index[p];
    });
    return tree;
  };

  /*
   * Fabrique un commit sans l'inscrire dans le dépôt local. Sert aux commits
   * créés directement sur GitHub (collaborateur, fusion de pull request).
   */
  GitEngine.prototype.detachedCommit = function (message, tree, parents) {
    this.counter++;
    var time = this.clock + this.counter * 60000;
    var payload = JSON.stringify({
      message: message,
      tree: tree,
      parents: parents,
      time: time,
      counter: this.counter
    });
    return {
      id: hashId(payload),
      message: message,
      parents: parents.slice(),
      tree: tree,
      author: AUTHOR,
      email: EMAIL,
      time: time
    };
  };

  GitEngine.prototype.createCommit = function (message, tree, parents) {
    var commit = this.detachedCommit(message, tree, parents);
    this.commits.push(commit);
    this.byId[commit.id] = commit;
    return commit;
  };

  GitEngine.prototype.makeCommit = function (message, tree, parents) {
    var commit = this.createCommit(message, tree, parents);
    this.branches[this.head] = commit.id;
    this.index = {};
    this.merging = null;
    return commit;
  };

  /* ------------------------------------------------------- dépôts distants */

  GitEngine.prototype.snapshot = function () {
    var self = this;
    var commits = {};
    Object.keys(this.byId).forEach(function (id) {
      var c = self.byId[id];
      commits[id] = {
        id: c.id,
        message: c.message,
        parents: c.parents.slice(),
        tree: clone(c.tree),
        author: c.author,
        email: c.email,
        time: c.time
      };
    });
    return { branches: clone(this.branches), commits: commits };
  };

  GitEngine.prototype.addRemote = function (name, url) {
    if (has(this.remotes, name)) return null;
    this.remotes[name] = { name: name, url: url, branches: {}, commits: {} };
    return this.remotes[name];
  };

  /*
   * Remplit un dépôt distant à partir de l'état local (utilisé par les
   * scénarios pour simuler un dépôt GitHub déjà existant).
   */
  GitEngine.prototype.seedRemote = function (name, url) {
    var snap = this.snapshot();
    var remote = {
      name: name,
      url: url,
      branches: clone(snap.branches),
      commits: snap.commits
    };
    this.remotes[name] = remote;
    var self = this;
    Object.keys(remote.branches).forEach(function (b) {
      if (remote.branches[b]) self.remoteRefs[name + '/' + b] = remote.branches[b];
    });
    return remote;
  };

  GitEngine.prototype.copyCommitsToRemote = function (remote, id) {
    var self = this;
    this.reachable([id]).forEach(function (cid) {
      if (has(remote.commits, cid)) return;
      var c = self.byId[cid];
      if (!c) return;
      remote.commits[cid] = {
        id: c.id,
        message: c.message,
        parents: c.parents.slice(),
        tree: clone(c.tree),
        author: c.author,
        email: c.email,
        time: c.time
      };
    });
  };

  GitEngine.prototype.storeRemoteCommit = function (remote, commit) {
    remote.commits[commit.id] = {
      id: commit.id,
      message: commit.message,
      parents: commit.parents.slice(),
      tree: clone(commit.tree),
      author: commit.author,
      email: commit.email,
      time: commit.time
    };
    return commit;
  };

  GitEngine.prototype.importRemote = function (remote) {
    var self = this;
    Object.keys(remote.commits).forEach(function (id) {
      if (!self.byId[id]) self.byId[id] = remote.commits[id];
    });
    Object.keys(remote.branches).forEach(function (b) {
      if (remote.branches[b]) self.remoteRefs[remote.name + '/' + b] = remote.branches[b];
    });
  };

  /*
   * Crée un commit directement sur le serveur, comme le ferait un collaborateur.
   */
  GitEngine.prototype.remoteCommit = function (remoteName, branch, message, files) {
    var remote = this.remotes[remoteName];
    if (!remote) return null;
    var baseId = remote.branches[branch];
    var baseTree = baseId && remote.commits[baseId] ? remote.commits[baseId].tree : {};
    var tree = applyFiles(baseTree, files || {});
    var commit = this.detachedCommit(message, tree, baseId ? [baseId] : []);
    this.storeRemoteCommit(remote, commit);
    remote.branches[branch] = commit.id;
    this.remoteRefs[remoteName + '/' + branch] = commit.id;
    return commit;
  };

  GitEngine.prototype.githubRepoName = function () {
    var origin = this.remotes.origin;
    var url = origin ? origin.url : '';
    var clean = url.replace(/\.git$/, '');
    var parts = clean.split(/[\/:]/).filter(Boolean);
    if (parts.length >= 2) return parts[parts.length - 2] + '/' + parts[parts.length - 1];
    return 'joueur/recipe-book';
  };

  GitEngine.prototype.aheadBehind = function (localId, remoteId) {
    var local = this.ancestors(localId);
    var remote = this.ancestors(remoteId);
    var ahead = 0;
    var behind = 0;
    local.forEach(function (id) { if (!remote.has(id)) ahead++; });
    remote.forEach(function (id) { if (!local.has(id)) behind++; });
    return { ahead: ahead, behind: behind };
  };

  GitEngine.prototype.upstreamOf = function (branch) {
    return this.upstream[branch] || null;
  };

  /*
   * Remplace la copie de travail par l'arbre d'un commit, en conservant les
   * fichiers non suivis (comme le fait un vrai changement de branche).
   */
  GitEngine.prototype.checkoutTree = function (id, previousTree, previousIndex) {
    var prevTree = previousTree || this.headTree();
    var prevIndex = previousIndex || this.index;
    var untracked = {};
    var self = this;
    Object.keys(this.work).forEach(function (p) {
      if (!has(prevTree, p) && !has(prevIndex, p)) untracked[p] = self.work[p];
    });
    this.work = clone(this.treeOf(id));
    Object.assign(this.work, untracked);
    this.index = {};
  };

  GitEngine.prototype.moveTo = function (id) {
    this.checkoutTree(id);
  };

  GitEngine.prototype.resolveRef = function (ref) {
    if (!ref || ref === 'HEAD' || ref === '@') return this.currentCommitId();
    var name = ref;
    var tilde = name.match(/^(.+?)((?:~\d*)+)$/);
    if (tilde) {
      var base = this.resolveRef(tilde[1]);
      if (!base) return null;
      var counts = tilde[2].match(/~(\d*)/g) || [];
      for (var i = 0; i < counts.length; i++) {
        var n = parseInt(counts[i].slice(1) || '1', 10);
        for (var k = 0; k < n; k++) {
          var c = this.byId[base];
          if (!c || !c.parents.length) return null;
          base = c.parents[0];
        }
      }
      return base;
    }
    if (has(this.branches, name)) return this.branches[name];
    var caret = name.match(/^(.+?)\^(\d*)$/);
    if (caret) {
      var cbase = this.resolveRef(caret[1]);
      if (!cbase) return null;
      var n = parseInt(caret[2] || '1', 10);
      for (var c = 0; c < n; c++) {
        var cc = this.byId[cbase];
        if (!cc || !cc.parents.length) return null;
        cbase = cc.parents[0];
      }
      return cbase;
    }
    if (this.byId[name]) return name;
    if (name.length >= 4) {
      var matches = Object.keys(this.byId).filter(function (id) {
        return id.indexOf(name) === 0;
      });
      if (matches.length === 1) return matches[0];
    }
    return null;
  };

  GitEngine.prototype.refLabels = function (id) {
    var labels = [];
    var self = this;
    Object.keys(this.branches).forEach(function (name) {
      if (self.branches[name] === id) {
        labels.push(name === self.head ? 'HEAD -> ' + name : name);
      }
    });
    Object.keys(this.remoteRefs).forEach(function (ref) {
      if (self.remoteRefs[ref] === id) labels.push(ref);
    });
    return labels.length ? ' (' + labels.join(', ') + ')' : '';
  };

  GitEngine.prototype.applyEdit = function (content) {
    return String(content).replace(/\\n/g, '\n');
  };

  /* -------------------------------------------------------------- commandes */

  GitEngine.prototype.run = function (input) {
    var raw = String(input == null ? '' : input).trim();
    if (!raw) return { lines: [] };
    this.history.push(raw);
    var tokens = tokenize(raw);
    var cmd = tokens[0];
    if (cmd === 'git') {
      if (tokens.length === 1) {
        return {
          lines: [
            line('usage : git <commande> [<arguments>]', 'out'),
            line('Tapez « help » pour voir les commandes disponibles.', 'muted')
          ]
        };
      }
      return this.git(tokens.slice(1));
    }
    if (cmd === 'gh') return this.gh(tokens.slice(1));
    return this.builtin(cmd, tokens.slice(1));
  };

  GitEngine.prototype.builtin = function (cmd, args) {
    if (cmd === 'help') return this.help();
    if (cmd === 'clear') return { lines: [], clear: true };
    if (cmd === 'pwd') return ok('~/recipe-book');
    if (cmd === 'ls') {
      var files = this.getFiles();
      if (!files.length) return { lines: [line('(dossier vide)', 'muted')] };
      return { lines: files.map(function (f) { return line(f, 'file'); }) };
    }
    if (cmd === 'cat') {
      if (!args[0]) return err('cat : précisez un fichier');
      if (!has(this.work, args[0])) return err('cat : ' + args[0] + ' : fichier introuvable');
      return { lines: this.work[args[0]].replace(/\n$/, '').split('\n').map(function (l) {
        return line(l, 'out');
      }) };
    }
    if (cmd === 'edit' || cmd === 'write') {
      if (!args[0]) return err('edit : précisez un fichier');
      if (args.length < 2) return err('edit : précisez le contenu entre guillemets');
      this.work[args[0]] = this.applyEdit(args[1]);
      return { lines: [line('✎ ' + args[0] + ' enregistré', 'muted')] };
    }
    if (cmd === 'append') {
      if (!args[0]) return err('append : précisez un fichier');
      if (args.length < 2) return err('append : précisez le texte à ajouter');
      this.work[args[0]] = (this.work[args[0]] || '') + this.applyEdit(args[1]);
      return { lines: [line('✎ ' + args[0] + ' enregistré', 'muted')] };
    }
    return err('commande inconnue : « ' + cmd + ' ». Tapez « help ».');
  };

  GitEngine.prototype.git = function (args) {
    var sub = args[0];
    var rest = args.slice(1);
    var known = ['init', 'status', 'add', 'commit', 'log', 'diff', 'branch',
      'switch', 'checkout', 'merge', 'reset', 'restore', 'rm', 'show',
      'config', 'remote', 'push', 'pull', 'fetch', 'help', 'version'];

    if (sub === '--version' || sub === 'version') {
      return ok('git version 2.45.0 (GitQuest)');
    }
    if (sub === 'help') return this.help();
    if (sub === 'config') {
      return { lines: [line('(configuration simulée : aucune action nécessaire)', 'muted')] };
    }
    if (sub !== 'init' && sub !== 'clone' && !this.initialized) {
      return err('fatal : ce n\'est pas un dépôt git (ou aucun des répertoires parents) : .git');
    }

    switch (sub) {
      case 'init': return this.cmdInit();
      case 'status': return this.cmdStatus();
      case 'add': return this.cmdAdd(rest);
      case 'commit': return this.cmdCommit(rest);
      case 'log': return this.cmdLog(rest);
      case 'diff': return this.cmdDiff(rest);
      case 'branch': return this.cmdBranch(rest);
      case 'switch': return this.cmdSwitch(rest, false);
      case 'checkout': return this.cmdSwitch(rest, true);
      case 'merge': return this.cmdMerge(rest);
      case 'reset': return this.cmdReset(rest);
      case 'restore': return this.cmdRestore(rest);
      case 'rm': return this.cmdRm(rest);
      case 'show': return this.cmdShow(rest);
      case 'remote': return this.cmdRemote(rest);
      case 'push': return this.cmdPush(rest);
      case 'pull': return this.cmdPull(rest);
      case 'fetch': return this.cmdFetch(rest);
      case 'clone': return this.cmdClone(rest);
      default:
        return err('git : « ' + sub + ' » n\'est pas une commande git. Tapez « help ».');
    }
  };

  GitEngine.prototype.cmdInit = function () {
    var already = this.initialized;
    this.initialized = true;
    if (!has(this.branches, 'main')) {
      this.head = 'main';
      this.branches.main = null;
    }
    return {
      lines: [
        line(already
          ? 'Réinitialisé le dépôt Git existant dans ~/recipe-book/.git/'
          : 'Dépôt Git vide initialisé dans ~/recipe-book/.git/', 'ok'),
        line('Branche par défaut : main', 'muted')
      ]
    };
  };

  GitEngine.prototype.cmdStatus = function () {
    var self = this;
    var s = this.statusInfo();
    var lines = [];
    lines.push(line('Sur la branche ' + this.head, 'branch'));
    var upstream = this.upstream[this.head];
    var localId = this.currentCommitId();
    if (upstream && localId && has(this.remoteRefs, upstream)) {
      var ab = this.aheadBehind(localId, this.remoteRefs[upstream]);
      if (!ab.ahead && !ab.behind) {
        lines.push(line('Votre branche est à jour avec « ' + upstream + ' ».', 'ok'));
      } else {
        if (ab.ahead) {
          lines.push(line('Votre branche est en avance de ' + ab.ahead +
            ' commit(s) sur « ' + upstream + ' ».', 'warn'));
          lines.push(line('  (utilisez « git push » pour publier vos commits)', 'muted'));
        }
        if (ab.behind) {
          lines.push(line('Votre branche est en retard de ' + ab.behind +
            ' commit(s) sur « ' + upstream + ' ».', 'warn'));
          lines.push(line('  (utilisez « git pull » pour intégrer les changements distants)', 'muted'));
        }
      }
    }
    if (!this.currentCommitId()) lines.push(line('', 'out'), line('Aucun commit pour l\'instant', 'muted'));
    if (this.merging) {
      lines.push(line('', 'out'));
      lines.push(line('Vous êtes en cours de fusion.', 'warn'));
      lines.push(line('  (corrigez les conflits puis lancez « git commit »)', 'muted'));
    }

    function section(title, items, cls) {
      if (!items.length) return;
      lines.push(line('', 'out'));
      lines.push(line(title, 'head'));
      items.forEach(function (item) {
        var label = item.type === 'new' ? 'nouveau fichier : '
          : item.type === 'deleted' ? 'supprimé : ' : 'modifié : ';
        lines.push(line('        ' + label + item.path, cls));
      });
    }

    section('Modifications qui seront validées :', s.staged, 'staged');
    section('Modifications qui ne seront pas validées :', s.unstaged, 'unstaged');

    if (s.untracked.length) {
      lines.push(line('', 'out'));
      lines.push(line('Fichiers non suivis :', 'head'));
      lines.push(line('  (utilisez « git add <fichier>... » pour inclure dans ce qui sera validé)', 'muted'));
      s.untracked.forEach(function (p) { lines.push(line('        ' + p, 'untracked')); });
    }

    if (s.clean) {
      lines.push(line('', 'out'));
      lines.push(line('rien à valider, la copie de travail est propre', 'ok'));
    } else if (!s.staged.length) {
      lines.push(line('', 'out'));
      lines.push(line('rien n\'a été ajouté à la validation mais des fichiers non suivis ou modifiés sont présents', 'muted'));
      lines.push(line('(utilisez « git add » puis « git commit »)', 'muted'));
    }
    return { lines: lines };
  };

  GitEngine.prototype.cmdAdd = function (args) {
    var self = this;
    if (!args.length) return err('Rien de spécifié, rien n\'a été ajouté.');
    var all = args.some(function (a) {
      return a === '.' || a === '-A' || a === '--all' || a === './';
    });
    if (all) {
      this.addAll();
      return { lines: [line('Tous les changements ont été indexés.', 'muted')] };
    }
    var paths = args.filter(function (a) { return a.charAt(0) !== '-'; });
    if (!paths.length) return err('git add : précisez un fichier ou « . »');
    for (var i = 0; i < paths.length; i++) {
      var matched = this.matchPaths(paths[i]);
      if (!matched.length) {
        return err('fatal : pathspec « ' + paths[i] + ' » ne correspond à aucun fichier');
      }
      matched.forEach(function (p) {
        if (has(self.work, p)) self.index[p] = self.work[p];
        else self.index[p] = null;
      });
    }
    return { lines: [] };
  };

  GitEngine.prototype.cmdCommit = function (args) {
    var autoStage = false;
    var message = null;
    var messages = [];
    for (var i = 0; i < args.length; i++) {
      var a = args[i];
      if (a === '-a' || a === '--all') autoStage = true;
      if (a === '-am' || a === '-ma') {
        autoStage = true;
        if (args[i + 1] !== undefined && args[i + 1].charAt(0) !== '-') {
          messages.push(args[++i]);
        }
      } else if (a === '-m' || a === '--message') {
        if (args[i + 1] !== undefined) messages.push(args[++i]);
      } else if (a.indexOf('-m') === 0 && a.length > 2) {
        messages.push(a.slice(2));
      } else if (a.indexOf('--message=') === 0) {
        messages.push(a.slice(10));
      }
    }
    if (messages.length) message = messages.join('\n\n');

    if (this.merging) {
      var self = this;
      var unresolved = this.merging.conflicts.filter(function (p) {
        return !has(self.index, p) || self.index[p] === null ||
          String(self.index[p]).indexOf('<<<<<<<') !== -1;
      });
      if (unresolved.length) {
        return {
          lines: [
            line('error: il reste des conflits non résolus :', 'err'),
            line('  ' + unresolved.join(', '), 'err'),
            line('Corrigez les fichiers, puis « git add <fichier> » avant de valider.', 'muted')
          ]
        };
      }
    }

    if (autoStage) this.stageTracked();
    var s = this.statusInfo();
    if (!s.staged.length && !this.merging) {
      if (s.untracked.length || s.unstaged.length) {
        return {
          lines: [
            line('aucune modification ajoutée à la validation mais des fichiers modifiés ou non suivis sont présents', 'err'),
            line('(utilisez « git add » pour indexer, ou « git commit -a »)', 'muted')
          ]
        };
      }
      return { lines: [line('rien à valider, la copie de travail est propre', 'err')] };
    }

    if (!message && !this.merging) {
      return {
        lines: [
          line('Abandon de la validation à cause d\'un message vide.', 'err'),
          line('Utilisez : git commit -m "votre message"', 'muted')
        ]
      };
    }

    var parentId = this.currentCommitId();
    var headTree = this.headTree();
    var tree = this.applyIndex(headTree, this.index);
    var wasMerging = this.merging;
    var parents = wasMerging
      ? [wasMerging.headId, wasMerging.targetId]
      : (parentId ? [parentId] : []);
    if (!message) message = 'Fusion de la branche « ' + wasMerging.branch + ' »';

    var previousTree = wasMerging ? this.treeOf(wasMerging.headId) : (parentId ? headTree : {});
    var commit = this.makeCommit(message, tree, parents);

    var files = 0;
    var ins = 0;
    var del = 0;
    var paths = new Set(Object.keys(previousTree).concat(Object.keys(tree)));
    paths.forEach(function (p) {
      if (previousTree[p] === tree[p]) return;
      files++;
      var counts = countChanges(previousTree[p], tree[p]);
      ins += counts.ins;
      del += counts.del;
    });

    var lines = [];
    lines.push(line('[' + this.head + ' ' + short(commit.id) + '] ' + message, 'ok'));
    lines.push(line(' ' + files + ' fichier(s) modifié(s), ' + ins +
      ' insertion(s)(+), ' + del + ' suppression(s)(-)', 'muted'));
    if (wasMerging) {
      this.merging = null;
      this.work = clone(tree);
      lines.push(line('Fusion terminée. La copie de travail est propre.', 'ok'));
    }
    return { lines: lines };
  };

  GitEngine.prototype.cmdLog = function (args) {
    var oneline = args.indexOf('--oneline') !== -1;
    var all = args.indexOf('--all') !== -1;
    var graph = args.indexOf('--graph') !== -1;
    var n = Infinity;
    for (var i = 0; i < args.length; i++) {
      if (args[i] === '-n' && args[i + 1]) n = parseInt(args[i + 1], 10) || Infinity;
      var m = args[i].match(/^-n(\d+)$/);
      if (m) n = parseInt(m[1], 10);
    }

    var self = this;
    var list;
    if (!this.currentCommitId()) {
      return { lines: [line('fatal : votre branche actuelle « ' + this.head + ' » n\'a encore aucun commit', 'err')] };
    }
    if (all) {
      var tips = Object.keys(this.branches).map(function (b) { return self.branches[b]; }).filter(Boolean);
      Object.keys(this.remoteRefs).forEach(function (ref) {
        if (self.remoteRefs[ref]) tips.push(self.remoteRefs[ref]);
      });
      list = Array.from(this.reachable(tips))
        .map(function (id) { return self.byId[id]; })
        .sort(function (a, b) { return b.time - a.time; });
    } else {
      list = this.currentLog();
    }
    list = list.slice(0, n);

    var lines = [];
    var prefix = graph ? '* ' : '';
    list.forEach(function (c, idx) {
      if (oneline) {
        lines.push(line(prefix + short(c.id) + self.refLabels(c.id) + ' ' + c.message, idx === 0 ? 'head' : 'out'));
      } else {
        if (idx > 0) lines.push(line('', 'out'));
        lines.push(line(prefix + 'commit ' + c.id + self.refLabels(c.id), 'head'));
        lines.push(line('Auteur : ' + c.author + ' <' + c.email + '>', 'muted'));
        lines.push(line('Date   : ' + fmtDate(c.time), 'muted'));
        lines.push(line('', 'out'));
        c.message.split('\n').forEach(function (l) {
          lines.push(line('    ' + l, 'out'));
        });
      }
    });
    return { lines: lines };
  };

  GitEngine.prototype.cmdDiff = function (args) {
    var staged = args.indexOf('--staged') !== -1 || args.indexOf('--cached') !== -1;
    var paths = args.filter(function (a) { return a.charAt(0) !== '-'; });
    var headTree = this.headTree();
    var self = this;
    var lines = [];

    if (staged) {
      var all = new Set(Object.keys(headTree).concat(Object.keys(this.index)));
      all.forEach(function (p) {
        if (paths.length && paths.indexOf(p) === -1) return;
        var old = has(headTree, p) ? headTree[p] : '';
        var neu = has(self.index, p) ? (self.index[p] === null ? '' : self.index[p]) : old;
        unifiedDiff(old, neu, p).forEach(function (l) { lines.push(line(l, 'diff')); });
      });
    } else {
      var workPaths = new Set(Object.keys(this.work).concat(Object.keys(this.index), Object.keys(headTree)));
      workPaths.forEach(function (p) {
        if (paths.length && paths.indexOf(p) === -1) return;
        if (!has(self.index, p) && !has(headTree, p)) return; /* non suivi */
        var idxVal = has(self.index, p)
          ? (self.index[p] === null ? '' : self.index[p])
          : (has(headTree, p) ? headTree[p] : '');
        var workVal = has(self.work, p) ? self.work[p] : '';
        if (workVal === idxVal) return;
        unifiedDiff(idxVal, workVal, p).forEach(function (l) { lines.push(line(l, 'diff')); });
      });
    }

    if (!lines.length) {
      return { lines: [line('(aucune différence)', 'muted')] };
    }
    return { lines: lines };
  };

  GitEngine.prototype.cmdBranch = function (args) {
    var self = this;
    var del = args.filter(function (a) { return a === '-d' || a === '-D'; }).length > 0;
    var listRemote = args.indexOf('-r') !== -1;
    var listAll = args.indexOf('-a') !== -1;
    var verbose = args.indexOf('-v') !== -1 || args.indexOf('-vv') !== -1;
    var names = args.filter(function (a) { return a.charAt(0) !== '-'; });

    if (del) {
      if (!names.length) return err('git branch -d : précisez une branche');
      for (var i = 0; i < names.length; i++) {
        var name = names[i];
        if (name === this.head) return err('error: impossible de supprimer la branche « ' + name + ' » : elle est actuellement extraite');
        if (!has(this.branches, name)) return err('error: la branche « ' + name + ' » n\'existe pas');
        delete this.branches[name];
      }
      return { lines: [line('Branche supprimée.', 'muted')] };
    }

    if (names.length) {
      var created = [];
      for (i = 0; i < names.length; i++) {
        name = names[i];
        if (!/^[A-Za-z0-9._\/-]+$/.test(name)) return err('fatal : « ' + name + ' » n\'est pas un nom de branche valide');
        if (has(this.branches, name)) return err('fatal : une branche nommée « ' + name + ' » existe déjà');
        this.branches[name] = this.currentCommitId();
        created.push(name);
      }
      return { lines: created.map(function (b) { return line('Branche « ' + b + ' » créée.', 'ok'); }) };
    }

    var lines = [];
    if (!listRemote) {
      this.getBranches().forEach(function (b) {
        var suffix = '';
        if (verbose && b.id) {
          var up = self.upstream[b.name];
          if (up) {
            var ab = has(self.remoteRefs, up) ? self.aheadBehind(b.id, self.remoteRefs[up]) : null;
            suffix = ' [' + up + (ab && ab.ahead ? ': en avance de ' + ab.ahead : '') +
              (ab && ab.behind ? ': en retard de ' + ab.behind : '') + ']';
          }
        }
        lines.push(line((b.current ? '* ' : '  ') + b.name +
          (b.short ? ' ' + b.short : '') + suffix, b.current ? 'branch' : 'out'));
      });
    }
    if (listRemote || listAll) {
      Object.keys(this.remoteRefs).sort().forEach(function (ref) {
        var id = self.remoteRefs[ref];
        lines.push(line('  remotes/' + ref + (id ? ' ' + short(id) : ''), 'muted'));
      });
    }
    return { lines: lines };
  };

  GitEngine.prototype.cmdSwitch = function (args, isCheckout) {
    var self = this;
    var create = args.indexOf('-c') !== -1 || args.indexOf('-b') !== -1 ||
      args.indexOf('--create') !== -1;
    var force = args.indexOf('-f') !== -1 || args.indexOf('--force') !== -1;
    var doubleDash = args.indexOf('--');

    if (isCheckout && doubleDash !== -1) {
      var file = args[doubleDash + 1];
      if (!file) return err('git checkout : précisez un fichier');
      return this.restoreFile(file, false);
    }

    var name = args.filter(function (a) { return a.charAt(0) !== '-'; })[0];
    if (!name) {
      return err((isCheckout ? 'git checkout' : 'git switch') + ' : précisez une branche');
    }

    if (!has(this.branches, name)) {
      if (isCheckout && (has(this.work, name) || has(this.headTree(), name))) {
        return this.restoreFile(name, false);
      }
      if (!create) return err('fatal : la branche « ' + name + ' » n\'existe pas');
    } else if (!create && name === this.head) {
      return ok('Déjà sur « ' + name + ' »');
    }

    if (create) {
      if (!/^[A-Za-z0-9._\/-]+$/.test(name)) {
        return err('fatal : « ' + name + ' » n\'est pas un nom de branche valide');
      }
      if (has(this.branches, name)) {
        return err('fatal : une branche nommée « ' + name + ' » existe déjà');
      }
    }

    var s = this.statusInfo();
    var dirty = s.staged.length || s.unstaged.length;
    if (dirty && !force) {
      return {
        lines: [
          line('error: vos modifications locales seraient écrasées par le changement de branche.', 'err'),
          line('Validez-les, remisez-les, ou utilisez « --force » pour les perdre.', 'muted')
        ]
      };
    }

    if (create) this.branches[name] = this.currentCommitId();

    this.lastHead = this.head;
    var previousTree = this.headTree();
    var previousIndex = clone(this.index);
    this.head = name;
    this.checkoutTree(this.currentCommitId(), previousTree, previousIndex);
    return {
      lines: [
        line('Basculement sur la branche « ' + name + ' »' +
          (create ? ' (créée depuis ' + (this.branches[name] ? short(this.branches[name]) : 'aucun commit') + ')' : ''), 'ok')
      ]
    };
  };

  /*
   * Fusionne un commit cible dans la branche courante. Utilisé par git merge
   * et par git pull. Suppose que l'état local est propre.
   */
  GitEngine.prototype.mergeInto = function (targetId, label) {
    var self = this;
    var headId = this.currentCommitId();
    if (!headId) return err('fatal : la branche actuelle n\'a aucun commit');

    if (this.isAncestor(targetId, headId)) return ok('Déjà à jour.');

    var s = this.statusInfo();
    if (s.staged.length || s.unstaged.length) {
      return {
        lines: [
          line('error: vos modifications locales seraient écrasées par la fusion.', 'err'),
          line('Validez-les ou utilisez « git restore » avant de fusionner.', 'muted')
        ]
      };
    }

    if (this.isAncestor(headId, targetId)) {
      var previousTree = this.headTree();
      var previousIndex = clone(this.index);
      this.branches[this.head] = targetId;
      this.checkoutTree(targetId, previousTree, previousIndex);
      return {
        lines: [
          line('Mise à jour ' + short(headId) + '..' + short(targetId), 'ok'),
          line('Avance rapide', 'ok')
        ]
      };
    }

    var head = this.treeOf(headId);
    var target = this.treeOf(targetId);
    var untrackedFiles = {};
    Object.keys(this.work).forEach(function (p) {
      if (!has(head, p) && !has(self.index, p)) untrackedFiles[p] = self.work[p];
    });

    var baseId = this.mergeBase(headId, targetId);
    var result = mergeTrees(this.treeOf(baseId), head, target, label);
    var merged = result.tree;
    var conflicts = result.conflicts;

    var lines = [];
    if (baseId) lines.push(line('Fusion de « ' + label + ' » dans « ' + this.head + ' »…', 'muted'));

    if (conflicts.length) {
      Object.keys(merged).forEach(function (p) {
        if (merged[p] === undefined) delete self.work[p];
        else self.work[p] = merged[p];
      });
      Object.keys(merged).forEach(function (p) {
        if (conflicts.indexOf(p) !== -1) return;
        self.index[p] = merged[p] === undefined ? null : merged[p];
      });
      this.merging = {
        branch: label,
        headId: headId,
        targetId: targetId,
        conflicts: conflicts
      };
      lines.push(line('CONFLIT (contenu) : conflit de fusion dans ' + conflicts.join(', '), 'err'));
      lines.push(line('La fusion automatique a échoué ; corrigez les conflits puis validez le résultat.', 'warn'));
      lines.push(line('Astuce : « edit ' + conflicts[0] + ' "..." » remplace le contenu du fichier.', 'muted'));
      return { lines: lines };
    }

    var tree = clone(head);
    Object.keys(merged).forEach(function (p) {
      if (merged[p] === undefined) delete tree[p];
      else tree[p] = merged[p];
    });
    var commit = this.makeCommit('Fusion de la branche « ' + label + ' »', tree, [headId, targetId]);
    this.work = clone(tree);
    Object.assign(this.work, untrackedFiles);
    this.index = {};
    lines.push(line('Fusion effectuée par la stratégie « ort ».', 'muted'));
    lines.push(line('[' + this.head + ' ' + short(commit.id) + '] Fusion de la branche « ' + label + ' »', 'ok'));
    return { lines: lines };
  };

  GitEngine.prototype.cmdMerge = function (args) {
    if (args.indexOf('--abort') !== -1) {
      if (!this.merging) return err('fatal : aucune fusion en cours');
      var back = this.merging.headId;
      var prevTree = this.headTree();
      var prevIndex = clone(this.index);
      this.merging = null;
      this.branches[this.head] = back;
      this.checkoutTree(back, prevTree, prevIndex);
      return ok('Fusion annulée.');
    }
    var name = args.filter(function (a) { return a.charAt(0) !== '-'; })[0];
    if (!name) return err('git merge : précisez une branche');
    if (this.merging) return err('error: une fusion est déjà en cours (utilisez « git commit » ou « git merge --abort »)');
    if (!has(this.branches, name)) return err('merge : « ' + name + ' » — branche inconnue');
    var targetId = this.branches[name];
    if (!targetId) return err('merge : la branche « ' + name + ' » n\'a aucun commit');
    return this.mergeInto(targetId, name);
  };

  /* ------------------------------------------------- GitHub et dépôts distants */

  GitEngine.prototype.cmdRemote = function (args) {
    var self = this;
    var sub = args[0];

    if (!args.length) {
      var names = Object.keys(this.remotes);
      if (!names.length) return { lines: [line('(aucun dépôt distant configuré)', 'muted')] };
      return { lines: names.map(function (n) { return line(n, 'out'); }) };
    }

    if (sub === '-v' || sub === '--verbose') {
      var out = [];
      Object.keys(this.remotes).forEach(function (n) {
        var r = self.remotes[n];
        out.push(line(n + '\t' + r.url + ' (fetch)', 'out'));
        out.push(line(n + '\t' + r.url + ' (push)', 'out'));
      });
      if (!out.length) out.push(line('(aucun dépôt distant configuré)', 'muted'));
      return { lines: out };
    }

    if (sub === 'add') {
      var name = args[1];
      var url = args[2];
      if (!name || !url) return err('usage : git remote add <nom> <url>');
      if (this.addRemote(name, url) === null) {
        return err('error: le dépôt distant « ' + name + ' » existe déjà.');
      }
      return {
        lines: [
          line('Dépôt distant « ' + name + ' » ajouté :', 'ok'),
          line('  ' + url + ' (fetch)', 'muted'),
          line('  ' + url + ' (push)', 'muted')
        ]
      };
    }

    if (sub === 'remove' || sub === 'rm') {
      var toRemove = args[1];
      if (!toRemove || !has(this.remotes, toRemove)) {
        return err('error: aucun dépôt distant nommé « ' + (toRemove || '') + ' ».');
      }
      delete this.remotes[toRemove];
      Object.keys(this.remoteRefs).forEach(function (ref) {
        if (ref.indexOf(toRemove + '/') === 0) delete self.remoteRefs[ref];
      });
      Object.keys(this.upstream).forEach(function (b) {
        if (self.upstream[b].indexOf(toRemove + '/') === 0) delete self.upstream[b];
      });
      return ok('Dépôt distant « ' + toRemove + ' » supprimé.');
    }

    if (sub === 'get-url') {
      var rn = args[1];
      if (!rn || !has(this.remotes, rn)) return err('error: aucun dépôt distant nommé « ' + (rn || '') + ' ».');
      return ok(this.remotes[rn].url);
    }

    if (has(this.remotes, sub)) {
      return { lines: [line(this.remotes[sub].url, 'out')] };
    }

    return err('git remote : sous-commande inconnue « ' + sub + ' ».');
  };

  GitEngine.prototype.cmdPush = function (args) {
    var setUpstream = args.indexOf('-u') !== -1 || args.indexOf('--set-upstream') !== -1;
    var force = args.indexOf('-f') !== -1 || args.indexOf('--force') !== -1;
    var pos = args.filter(function (a) { return a.charAt(0) !== '-'; });
    var remoteName = pos[0] || 'origin';
    var refspec = pos[1] || this.head;
    var parts = refspec.split(':');
    var branch = parts[0] || this.head;
    var remoteBranch = parts[1] || branch;

    if (!has(this.remotes, remoteName)) {
      return {
        lines: [
          line('fatal : « ' + remoteName + ' » ne ressemble pas à un dépôt distant.', 'err'),
          line('Ajoute-le avec : git remote add ' + remoteName + ' <url>', 'muted')
        ]
      };
    }
    if (!has(this.branches, branch)) {
      return err('error: la branche locale « ' + branch + ' » n\'existe pas.');
    }
    var localId = this.branches[branch];
    if (!localId) return err('error: la branche « ' + branch + ' » n\'a aucun commit à envoyer.');

    var remote = this.remotes[remoteName];
    var remoteId = remote.branches[remoteBranch];

    if (remoteId && !this.isAncestor(remoteId, localId) && !force) {
      return {
        lines: [
          line(' ! [rejeté]        ' + branch + ' -> ' + remoteBranch + ' (non-fast-forward)', 'err'),
          line('error: la mise à jour a été rejetée car le dépôt distant contient', 'err'),
          line('des commits que tu n\'as pas encore récupérés.', 'err'),
          line('Astuce : git pull ' + remoteName + ' ' + remoteBranch + ' puis réessaie.', 'muted')
        ]
      };
    }

    this.copyCommitsToRemote(remote, localId);
    remote.branches[remoteBranch] = localId;
    this.remoteRefs[remoteName + '/' + remoteBranch] = localId;
    if (setUpstream) this.upstream[branch] = remoteName + '/' + remoteBranch;

    var lines = [line('Vers ' + remoteHost(remote.url), 'muted')];
    if (!remoteId) {
      lines.push(line(' * [nouvelle branche]  ' + branch + ' -> ' + remoteBranch, 'ok'));
    } else if (remoteId === localId) {
      lines.push(line('Tout est à jour.', 'muted'));
    } else {
      lines.push(line('   ' + short(remoteId) + '..' + short(localId) + '  ' +
        branch + ' -> ' + remoteBranch, 'ok'));
    }
    if (setUpstream) {
      lines.push(line('La branche « ' + branch + ' » est configurée pour suivre « ' +
        remoteName + '/' + remoteBranch + ' ».', 'ok'));
    }
    return { lines: lines };
  };

  GitEngine.prototype.cmdFetch = function (args) {
    var self = this;
    var pos = args.filter(function (a) { return a.charAt(0) !== '-'; });
    var remoteName = pos[0] || 'origin';
    if (!has(this.remotes, remoteName)) {
      return {
        lines: [
          line('fatal : « ' + remoteName + ' » ne ressemble pas à un dépôt distant.', 'err'),
          line('Ajoute-le avec : git remote add ' + remoteName + ' <url>', 'muted')
        ]
      };
    }
    var remote = this.remotes[remoteName];
    var before = {};
    Object.keys(remote.branches).forEach(function (b) {
      before[b] = self.remoteRefs[remoteName + '/' + b] || null;
    });
    this.importRemote(remote);

    var lines = [line('Depuis ' + remoteHost(remote.url), 'muted')];
    var changed = 0;
    Object.keys(remote.branches).sort().forEach(function (b) {
      var id = remote.branches[b];
      var old = before[b];
      if (old === id) return;
      changed++;
      if (!old) {
        lines.push(line(' * [nouvelle branche] ' + b + ' -> ' + remoteName + '/' + b, 'ok'));
      } else {
        lines.push(line('   ' + short(old) + '..' + short(id) + '  ' +
          b + ' -> ' + remoteName + '/' + b, 'ok'));
      }
    });
    if (!changed) lines.push(line('Tout est à jour.', 'muted'));
    return { lines: lines };
  };

  GitEngine.prototype.cmdPull = function (args) {
    var pos = args.filter(function (a) { return a.charAt(0) !== '-'; });
    var remoteName = pos[0] || 'origin';
    var branch = pos[1] || this.head;
    if (!has(this.remotes, remoteName)) {
      return {
        lines: [
          line('fatal : « ' + remoteName + ' » ne ressemble pas à un dépôt distant.', 'err'),
          line('Ajoute-le avec : git remote add ' + remoteName + ' <url>', 'muted')
        ]
      };
    }
    var remote = this.remotes[remoteName];
    if (!remote.branches[branch]) {
      return err('fatal : la branche distante « ' + remoteName + '/' + branch + ' » est introuvable.');
    }
    this.importRemote(remote);
    var result = this.mergeInto(remote.branches[branch], remoteName + '/' + branch);
    result.lines.unshift(line('Depuis ' + remoteHost(remote.url), 'muted'));
    return result;
  };

  GitEngine.prototype.cmdClone = function (args) {
    var pos = args.filter(function (a) { return a.charAt(0) !== '-'; });
    var url = pos[0];
    if (!url) return err('usage : git clone <url>');
    if (this.initialized) {
      return {
        lines: [
          line('fatal : la destination « recipe-book » existe déjà et n\'est pas un dépôt vide.', 'err'),
          line('Le clone sert à récupérer un projet existant dans un dossier vide.', 'muted')
        ]
      };
    }
    var source = this.cloneSource;
    if (!source || (source.url && normalizeUrl(source.url) !== normalizeUrl(url))) {
      return {
        lines: [
          line('fatal : dépôt distant introuvable : ' + url, 'err'),
          line('Dans GitQuest, utilise l\'URL indiquée par la mission.', 'muted')
        ]
      };
    }

    var mainId = source.branches.main || null;
    this.initialized = true;
    this.head = 'main';
    this.branches = { main: mainId };
    this.byId = {};
    var self = this;
    Object.keys(source.commits).forEach(function (id) {
      self.byId[id] = source.commits[id];
    });
    this.commits = Object.keys(this.byId).map(function (id) { return self.byId[id]; });
    this.work = clone(this.treeOf(mainId));
    this.index = {};
    this.remotes = {
      origin: {
        name: 'origin',
        url: url,
        branches: clone(source.branches),
        commits: source.commits
      }
    };
    this.remoteRefs = {};
    Object.keys(source.branches).forEach(function (b) {
      if (source.branches[b]) self.remoteRefs['origin/' + b] = source.branches[b];
    });
    this.upstream = { main: 'origin/main' };

    var count = Object.keys(this.byId).length;
    return {
      lines: [
        line('Clonage dans « recipe-book »…', 'muted'),
        line('remote: Énumération des objets: ' + count + ', fait.', 'muted'),
        line('Réception d\'objets: 100% (' + count + '/' + count + '), fait.', 'muted'),
        line('Dépôt cloné depuis ' + remoteHost(url) + '.', 'ok'),
        line('La branche « main » est configurée pour suivre « origin/main ».', 'ok')
      ]
    };
  };

  /* --------------------------------------------------------------- GitHub CLI */

  GitEngine.prototype.gh = function (args) {
    var sub = args[0];
    if (!sub || sub === 'help' || sub === '--help') {
      return {
        lines: [
          line('Commandes GitHub simulées :', 'head'),
          line('  gh repo view', 'out'),
          line('  gh pr create [--title "titre"] [--head branche] [--base main]', 'out'),
          line('  gh pr list', 'out'),
          line('  gh pr view <numéro>', 'out'),
          line('  gh pr merge <numéro> [--squash]', 'out'),
          line('  gh pr close <numéro>', 'out')
        ]
      };
    }
    if (!this.initialized) return err('fatal : ce n\'est pas un dépôt git.');
    if (sub === 'repo') return this.ghRepo(args.slice(1));
    if (sub === 'pr') return this.ghPr(args.slice(1));
    return err('gh : commande inconnue « ' + sub + ' ». Tapez « gh help ».');
  };

  GitEngine.prototype.ghRepo = function (args) {
    var sub = args[0] || 'view';
    if (sub !== 'view') return err('gh repo : seule la commande « view » est simulée.');
    var repo = this.githubRepoName();
    var origin = this.remotes.origin;
    var open = this.github.pullRequests.filter(function (p) { return p.state === 'open'; }).length;
    var merged = this.github.pullRequests.filter(function (p) { return p.state === 'merged'; }).length;
    var branches = origin ? Object.keys(origin.branches) : [];
    var lines = [
      line(repo, 'head'),
      line('https://github.com/' + repo, 'muted'),
      line('Visibilité : public', 'muted'),
      line('Dépôt distant : ' + (origin ? origin.url : 'aucun'), 'out'),
      line('Branches distantes : ' + (branches.length ? branches.join(', ') : 'aucune'), 'out'),
      line('Pull requests : ' + open + ' ouverte(s), ' + merged + ' fusionnée(s)', 'out')
    ];
    return { lines: lines };
  };

  GitEngine.prototype.ghPr = function (args) {
    var self = this;
    var sub = args[0];
    var rest = args.slice(1);
    var repo = this.githubRepoName();
    var origin = this.remotes.origin;

    function needRemote() {
      return {
        lines: [
          line('error: aucun dépôt distant « origin ».', 'err'),
          line('Configure-le avec : git remote add origin <url>', 'muted')
        ]
      };
    }

    if (sub === 'create') {
      if (!origin) return needRemote();
      var parsed = parseFlags(rest);
      var head = parsed.values.head || this.head;
      var base = parsed.values.base || 'main';
      var title = parsed.values.title || 'Mise à jour de ' + head;

      if (!origin.branches[head]) {
        return {
          lines: [
            line('error: la branche « ' + head + ' » n\'existe pas sur le dépôt distant.', 'err'),
            line('Pousse-la d\'abord : git push -u origin ' + head, 'muted')
          ]
        };
      }
      if (!origin.branches[base]) {
        return err('error: la branche de base « ' + base + ' » n\'existe pas sur le dépôt distant.');
      }
      if (head === base) return err('error: la branche source et la branche de base sont identiques.');
      var duplicate = this.github.pullRequests.some(function (p) {
        return p.state === 'open' && p.head === head && p.base === base;
      });
      if (duplicate) return err('Une pull request ouverte existe déjà pour « ' + head + ' » → « ' + base + ' ».');

      var number = this.github.nextNumber++;
      var pr = {
        number: number,
        title: title,
        head: head,
        base: base,
        state: 'open',
        url: 'https://github.com/' + repo + '/pull/' + number
      };
      this.github.pullRequests.push(pr);
      return {
        lines: [
          line('Création de la pull request pour ' + repo + '…', 'muted'),
          line('#' + number + ' ' + title, 'ok'),
          line(pr.url, 'file'),
          line('Astuce : gh pr merge ' + number + ' pour la fusionner.', 'muted')
        ]
      };
    }

    if (sub === 'list') {
      if (!this.github.pullRequests.length) return { lines: [line('Aucune pull request.', 'muted')] };
      var lines = [line('N°   État      Branche                         Titre', 'head')];
      this.github.pullRequests.forEach(function (p) {
        var state = p.state === 'open' ? 'ouverte' : p.state === 'merged' ? 'fusionnée' : 'fermée';
        var branch = p.head + ' → ' + p.base;
        lines.push(line('#' + String(p.number).padEnd(3) + ' ' + state.padEnd(9) + ' ' +
          branch.padEnd(30) + ' ' + p.title, p.state === 'open' ? 'out' : 'muted'));
      });
      return { lines: lines };
    }

    if (sub === 'view') {
      var num = parseInt(String(rest[0] || '').replace('#', ''), 10);
      var found = this.github.pullRequests.filter(function (p) { return p.number === num; })[0];
      if (!found) return err('error: aucune pull request #' + (isNaN(num) ? '?' : num) + '.');
      return {
        lines: [
          line('#' + found.number + ' ' + found.title, 'head'),
          line('État : ' + found.state, found.state === 'merged' ? 'ok' : 'out'),
          line(found.head + ' → ' + found.base, 'branch'),
          line(found.url, 'muted')
        ]
      };
    }

    if (sub === 'merge') {
      if (!origin) return needRemote();
      var parsedMerge = parseFlags(rest);
      var n = parseInt(String(parsedMerge.positional[0] || '').replace('#', ''), 10);
      var pr = this.github.pullRequests.filter(function (p) { return p.number === n; })[0];
      if (!pr) return err('error: aucune pull request #' + (isNaN(n) ? '?' : n) + '.');
      if (pr.state === 'merged') return err('La pull request #' + n + ' est déjà fusionnée.');
      if (pr.state === 'closed') return err('La pull request #' + n + ' est fermée.');

      var baseId = origin.branches[pr.base];
      var headId = origin.branches[pr.head];
      if (!baseId || !headId) return err('error: branches distantes introuvables pour cette pull request.');

      var mergeId = null;
      if (this.isAncestor(headId, baseId)) {
        mergeId = baseId;
      } else if (this.isAncestor(baseId, headId)) {
        origin.branches[pr.base] = headId;
        this.remoteRefs['origin/' + pr.base] = headId;
        mergeId = headId;
      } else {
        var baseTree = this.treeOf(this.mergeBase(baseId, headId));
        var result = mergeTrees(baseTree, this.treeOf(baseId), this.treeOf(headId), pr.head);
        if (result.conflicts.length) {
          return {
            lines: [
              line('✖ La pull request #' + n + ' ne peut pas être fusionnée.', 'err'),
              line('Conflits dans : ' + result.conflicts.join(', '), 'err'),
              line('Résous-les dans une branche locale, pousse la correction, puis réessaie.', 'muted')
            ]
          };
        }
        var tree = {};
        Object.keys(result.tree).forEach(function (p) {
          if (result.tree[p] !== undefined) tree[p] = result.tree[p];
        });
        var message = parsedMerge.flags.squash
          ? pr.title + ' (#' + n + ')'
          : 'Fusion de la pull request #' + n + ' : ' + pr.title;
        var parents = parsedMerge.flags.squash ? [baseId] : [baseId, headId];
        var commit = this.detachedCommit(message, tree, parents);
        this.storeRemoteCommit(origin, commit);
        origin.branches[pr.base] = commit.id;
        this.remoteRefs['origin/' + pr.base] = commit.id;
        mergeId = commit.id;
      }

      pr.state = 'merged';
      pr.mergeCommit = mergeId;
      return {
        lines: [
          line('✔ Pull request #' + n + ' fusionnée dans « ' + pr.base + ' ».', 'ok'),
          line('Commit de fusion : ' + short(mergeId), 'muted'),
          line('Pense à récupérer la fusion en local : git pull origin ' + pr.base, 'muted')
        ]
      };
    }

    if (sub === 'close') {
      var closeNum = parseInt(String(rest[0] || '').replace('#', ''), 10);
      var closePr = this.github.pullRequests.filter(function (p) { return p.number === closeNum; })[0];
      if (!closePr) return err('error: aucune pull request #' + (isNaN(closeNum) ? '?' : closeNum) + '.');
      if (closePr.state !== 'open') return err('Cette pull request n\'est pas ouverte.');
      closePr.state = 'closed';
      return ok('Pull request #' + closeNum + ' fermée.');
    }

    return err('gh pr : sous-commande inconnue. Utilise create, list, view, merge ou close.');
  };

  GitEngine.prototype.cmdReset = function (args) {
    var mode = 'mixed';
    if (args.indexOf('--soft') !== -1) mode = 'soft';
    if (args.indexOf('--hard') !== -1) mode = 'hard';
    if (args.indexOf('--mixed') !== -1) mode = 'mixed';
    var ref = args.filter(function (a) { return a.charAt(0) !== '-'; })[0] || 'HEAD';
    var id = this.resolveRef(ref);
    if (!id) return err('fatal : référence inconnue : ' + ref);

    var previousTree = this.headTree();
    var previousIndex = clone(this.index);
    this.branches[this.head] = id;
    this.merging = null;
    if (mode === 'hard') {
      this.checkoutTree(id, previousTree, previousIndex);
    } else if (mode === 'mixed') {
      this.index = {};
    }

    var c = this.byId[id];
    var lines = [];
    if (mode === 'hard') {
      lines.push(line('HEAD est maintenant à ' + short(id) + ' ' + c.message, 'ok'));
    } else {
      lines.push(line('Réinitialisation à ' + short(id), 'muted'));
      lines.push(line(mode === 'soft'
        ? 'Les modifications sont conservées et restent indexées.'
        : 'Les modifications sont conservées mais non indexées.', 'muted'));
    }
    return { lines: lines };
  };

  GitEngine.prototype.restoreFile = function (path, stagedOnly) {
    var headTree = this.headTree();
    if (stagedOnly) {
      if (!has(this.index, path)) return err('error: le chemin « ' + path + ' » n\'est pas indexé');
      delete this.index[path];
      return ok('Désindexé : ' + path);
    }
    var source;
    if (has(this.index, path) && this.index[path] !== null) source = this.index[path];
    else if (has(headTree, path)) source = headTree[path];
    else return err('error: le chemin « ' + path + ' » ne correspond à aucun fichier suivi');
    this.work[path] = source;
    return ok('Restauré : ' + path);
  };

  GitEngine.prototype.cmdRestore = function (args) {
    var self = this;
    var staged = args.indexOf('--staged') !== -1;
    var both = staged && args.indexOf('--worktree') !== -1;
    var paths = args.filter(function (a) { return a.charAt(0) !== '-'; });
    if (!paths.length) return err('git restore : précisez un fichier');
    var lines = [];

    if (both) {
      paths.forEach(function (p) {
        var r1 = self.restoreFile(p, true);
        var r2 = self.restoreFile(p, false);
        lines = lines.concat(r1.lines, r2.lines);
      });
      return { lines: lines };
    }
    paths.forEach(function (p) {
      var r = self.restoreFile(p, staged);
      lines = lines.concat(r.lines);
    });
    return { lines: lines };
  };

  GitEngine.prototype.cmdRm = function (args) {
    var cached = args.indexOf('--cached') !== -1;
    var paths = args.filter(function (a) { return a.charAt(0) !== '-'; });
    if (!paths.length) return err('git rm : précisez un fichier');
    var self = this;
    var lines = [];
    paths.forEach(function (p) {
      if (!has(self.work, p) && !has(self.headTree(), p)) {
        lines.push(line('fatal : pathspec « ' + p + ' » ne correspond à aucun fichier', 'err'));
        return;
      }
      if (cached) {
        delete self.index[p];
        lines.push(line('supprimé de l\'index : ' + p, 'muted'));
      } else {
        delete self.work[p];
        self.index[p] = null;
        lines.push(line('supprimé : ' + p, 'muted'));
      }
    });
    return { lines: lines };
  };

  GitEngine.prototype.cmdShow = function (args) {
    var ref = args.filter(function (a) { return a.charAt(0) !== '-'; })[0] || 'HEAD';
    var id = this.resolveRef(ref);
    if (!id) return err('fatal : référence inconnue : ' + ref);
    var c = this.byId[id];
    var lines = [
      line('commit ' + c.id + this.refLabels(c.id), 'head'),
      line('Auteur : ' + c.author + ' <' + c.email + '>', 'muted'),
      line('Date   : ' + fmtDate(c.time), 'muted'),
      line('', 'out')
    ];
    c.message.split('\n').forEach(function (l) { lines.push(line('    ' + l, 'out')); });
    var parentTree = c.parents.length ? this.treeOf(c.parents[0]) : {};
    var paths = new Set(Object.keys(parentTree).concat(Object.keys(c.tree)));
    var self = this;
    paths.forEach(function (p) {
      if (parentTree[p] === c.tree[p]) return;
      lines.push(line('', 'out'));
      unifiedDiff(parentTree[p] || '', c.tree[p] || '', p).forEach(function (l) {
        lines.push(line(l, 'diff'));
      });
    });
    return { lines: lines };
  };

  GitEngine.prototype.help = function () {
    var rows = [
      ['', 'Commandes Git'],
      ['git init', 'initialiser un dépôt'],
      ['git status', 'voir l\'état des fichiers'],
      ['git add <fichier> | .', 'indexer des changements'],
      ['git commit -m "message"', 'créer un commit'],
      ['git log --oneline', 'voir l\'historique'],
      ['git diff [--staged]', 'voir les différences'],
      ['git branch [nom]', 'lister / créer une branche'],
      ['git switch -c <nom>', 'créer une branche et basculer dessus'],
      ['git switch <nom>', 'changer de branche'],
      ['git merge <nom>', 'fusionner une branche'],
      ['git reset --hard HEAD~1', 'revenir au commit précédent'],
      ['git restore <fichier>', 'annuler des modifications locales'],
      ['git show <ref>', 'afficher un commit'],
      ['', 'GitHub et dépôts distants'],
      ['git remote add origin <url>', 'relier le dépôt à GitHub'],
      ['git remote -v', 'voir les dépôts distants'],
      ['git push -u origin main', 'publier et suivre la branche'],
      ['git push', 'publier les nouveaux commits'],
      ['git fetch', 'récupérer sans fusionner'],
      ['git pull', 'récupérer et fusionner'],
      ['git clone <url>', 'copier un dépôt distant'],
      ['gh repo view', 'voir le dépôt GitHub'],
      ['gh pr create --title "..."', 'ouvrir une pull request'],
      ['gh pr list / view <n>', 'lister / détailler les pull requests'],
      ['gh pr merge <n> [--squash]', 'fusionner une pull request'],
      ['gh pr close <n>', 'fermer une pull request'],
      ['', 'Simulateur'],
      ['ls / cat <fichier>', 'lister / lire les fichiers'],
      ['edit <fichier> "contenu"', 'remplacer un fichier (\\n = nouvelle ligne)'],
      ['append <fichier> "texte"', 'ajouter à la fin d\'un fichier'],
      ['clear', 'nettoyer le terminal'],
      ['help', 'afficher cette aide']
    ];
    return {
      lines: rows.map(function (r) {
        return line(r[0] ? r[0].padEnd(28) + ' ' + r[1] : r[1], r[0] ? 'out' : 'head');
      })
    };
  };

  return GitEngine;
});
