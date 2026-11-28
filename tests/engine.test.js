'use strict';

const test = require('node:test');
const assert = require('node:assert');
const GitEngine = require('../js/engine.js');
const { levels, sandbox } = require('../js/levels.js');

function fresh(files) {
  const e = new GitEngine();
  e.run('git init');
  Object.assign(e.work, files || {});
  return e;
}

function commitAll(e, message) {
  e.run('git add .');
  return e.run('git commit -m "' + message + '"');
}

test('init : les commandes échouent avant git init', () => {
  const e = new GitEngine();
  const res = e.run('git status');
  assert.match(res.lines[0].text, /n'est pas un dépôt git/);
  e.run('git init');
  assert.equal(e.initialized, true);
  assert.equal(e.head, 'main');
});

test('status : un fichier neuf est non suivi', () => {
  const e = fresh({ 'README.md': 'bonjour\n' });
  const s = e.statusInfo();
  assert.deepEqual(s.untracked, ['README.md']);
  assert.equal(s.clean, false);
  assert.match(e.run('git status').lines.map(l => l.text).join('\n'), /README\.md/);
});

test('add puis commit : crée un commit propre', () => {
  const e = fresh({ 'README.md': 'bonjour\n' });
  e.run('git add README.md');
  assert.equal(e.index['README.md'], 'bonjour\n');
  const res = commitAll(e, 'Premier commit');
  assert.match(res.lines[0].text, /\[main /);
  assert.equal(e.currentLog().length, 1);
  assert.equal(e.headTree()['README.md'], 'bonjour\n');
  assert.equal(e.statusInfo().clean, true);
  assert.equal(e.index && Object.keys(e.index).length, 0);
});

test('commit sans changement : erreur explicite', () => {
  const e = fresh({ 'a.txt': 'a\n' });
  commitAll(e, 'un');
  const res = e.run('git commit -m "deux"');
  assert.match(res.lines[0].text, /rien à valider/);
});

test('commit sans message : refusé', () => {
  const e = fresh({ 'a.txt': 'a\n' });
  e.run('git add .');
  const res = e.run('git commit');
  assert.match(res.lines[0].text, /message vide/);
  assert.equal(e.currentLog().length, 0);
});

test('diff : montre les lignes ajoutées et supprimées', () => {
  const e = fresh({ 'a.txt': 'un\ndeux\n' });
  commitAll(e, 'base');
  e.work['a.txt'] = 'un\ntrois\n';
  const out = e.run('git diff').lines.map(l => l.text);
  assert.ok(out.some(l => l.startsWith('-deux')));
  assert.ok(out.some(l => l.startsWith('+trois')));
  assert.deepEqual(e.run('git diff --staged').lines.map(l => l.text), ['(aucune différence)']);
  e.run('git add a.txt');
  const staged = e.run('git diff --staged').lines.map(l => l.text);
  assert.ok(staged.some(l => l.startsWith('+trois')));
});

test('diff : ignore les fichiers non suivis', () => {
  const e = fresh({ 'a.txt': 'a\n', 'b.txt': 'b\n' });
  commitAll(e, 'base');
  e.work['b.txt'] = 'modifié\n';
  e.work['c.txt'] = 'nouveau\n';
  const out = e.run('git diff').lines.map(l => l.text).join('\n');
  assert.match(out, /b\.txt/);
  assert.doesNotMatch(out, /c\.txt/);
});

test('branches : commits isolés puis avance rapide', () => {
  const e = fresh({ 'a.txt': 'base\n' });
  commitAll(e, 'base');
  e.run('git switch -c experience');
  e.work['a.txt'] = 'exp\n';
  commitAll(e, 'exp');
  assert.equal(e.branches.experience === e.branches.main, false);
  e.run('git switch main');
  assert.equal(e.work['a.txt'], 'base\n');
  e.run('git merge experience');
  assert.equal(e.branches.main, e.branches.experience);
  assert.equal(e.work['a.txt'], 'exp\n');
  assert.equal(e.statusInfo().clean, true);
});

test('changement de branche : conserve les fichiers non suivis', () => {
  const e = fresh({ 'a.txt': 'base\n', 'note.txt': 'libre\n' });
  commitAll(e, 'base');
  e.run('git switch -c exp');
  assert.equal(e.work['note.txt'], 'libre\n');
  e.run('git switch main');
  assert.equal(e.work['note.txt'], 'libre\n');
});

test('fusion : conflit, résolution puis commit à deux parents', () => {
  const e = fresh({ 'a.txt': 'valeur\n' });
  commitAll(e, 'base');
  e.run('git switch -c exp');
  e.work['a.txt'] = 'exp\n';
  commitAll(e, 'exp');
  e.run('git switch main');
  e.work['a.txt'] = 'main\n';
  commitAll(e, 'main');

  e.run('git merge exp');
  assert.ok(e.merging);
  assert.match(e.work['a.txt'], /<<<<<<< HEAD/);
  const bad = e.run('git commit -m "fusion"');
  assert.match(bad.lines[0].text, /conflits non résolus/);

  e.work['a.txt'] = 'resolu\n';
  e.run('git add a.txt');
  e.run('git commit -m "fusion"');
  assert.equal(e.merging, null);
  const c = e.currentCommit();
  assert.equal(c.parents.length, 2);
  assert.equal(c.tree['a.txt'], 'resolu\n');
  assert.equal(e.statusInfo().clean, true);
});

test('merge --abort : revient à l’état d’avant la fusion', () => {
  const e = fresh({ 'a.txt': 'base\n' });
  commitAll(e, 'base');
  e.run('git switch -c exp');
  e.work['a.txt'] = 'exp\n';
  commitAll(e, 'exp');
  e.run('git switch main');
  e.work['a.txt'] = 'main\n';
  commitAll(e, 'main');
  const before = e.branches.main;

  e.run('git merge exp');
  e.run('git merge --abort');
  assert.equal(e.merging, null);
  assert.equal(e.branches.main, before);
  assert.equal(e.work['a.txt'], 'main\n');
});

test('reset --hard HEAD~1 : recule d’un commit', () => {
  const e = fresh({ 'a.txt': 'un\n' });
  commitAll(e, 'un');
  e.work['a.txt'] = 'deux\n';
  commitAll(e, 'deux');
  const res = e.run('git reset --hard HEAD~1');
  assert.equal(res.lines.length > 0, true);
  assert.equal(e.currentLog().length, 1);
  assert.equal(e.work['a.txt'], 'un\n');
  assert.equal(e.statusInfo().clean, true);
});

test('restore : annule et désindexe', () => {
  const e = fresh({ 'a.txt': 'un\n' });
  commitAll(e, 'un');
  e.work['a.txt'] = 'modifié\n';
  e.run('git add a.txt');
  e.run('git restore --staged a.txt');
  assert.equal(e.statusInfo().staged.length, 0);
  assert.equal(e.work['a.txt'], 'modifié\n');
  e.run('git restore a.txt');
  assert.equal(e.work['a.txt'], 'un\n');
});

test('edit et append : le contenu prend en charge les sauts de ligne', () => {
  const e = fresh();
  e.run('edit a.txt "ligne 1\\nligne 2"');
  assert.equal(e.work['a.txt'], 'ligne 1\nligne 2');
  e.run('append a.txt "\\nligne 3"');
  assert.equal(e.work['a.txt'], 'ligne 1\nligne 2\nligne 3');
});

test('chaque mission se termine avec sa solution', () => {
  levels.forEach((level) => {
    const e = new GitEngine();
    level.setup(e);
    const ctx = { history: level.solution.slice() };
    level.solution.forEach((cmd) => {
      e.run(cmd);
    });
    assert.equal(
      level.check(e, ctx),
      true,
      'La mission « ' + level.title + ' » devrait être validée après : ' +
      level.solution.join(' ; ')
    );
  });
});

test('bac à sable : dépôt et branches prêts', () => {
  const e = new GitEngine();
  sandbox.setup(e);
  assert.equal(e.currentLog().length >= 2, true);
  assert.ok(e.branches.main);
  assert.ok(e.branches.experience);
  assert.notEqual(e.branches.main, e.branches.experience);
  assert.equal(e.head, 'main');
});
