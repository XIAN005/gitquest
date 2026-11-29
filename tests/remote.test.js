'use strict';

const test = require('node:test');
const assert = require('node:assert');
const GitEngine = require('../js/engine.js');

const URL = 'https://github.com/joueur/recipe-book.git';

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

test('remote : ajout, liste et suppression', () => {
  const e = fresh({ 'a.txt': 'a\n' });
  commitAll(e, 'base');
  e.run('git remote add origin ' + URL);
  assert.equal(e.remotes.origin.url, URL);
  assert.match(e.run('git remote -v').lines.map(l => l.text).join('\n'), /origin/);
  e.run('git remote remove origin');
  assert.equal(e.remotes.origin, undefined);
});

test('push -u : publie les commits et configure le suivi', () => {
  const e = fresh({ 'a.txt': 'a\n' });
  commitAll(e, 'base');
  e.run('git remote add origin ' + URL);
  const res = e.run('git push -u origin main');
  assert.match(res.lines.map(l => l.text).join('\n'), /nouvelle branche/);
  assert.equal(e.upstream.main, 'origin/main');
  assert.equal(e.remotes.origin.branches.main, e.branches.main);
  assert.match(e.run('git status').lines.map(l => l.text).join('\n'), /à jour/);
});

test('push : refuse un dépôt distant en avance (non-fast-forward)', () => {
  const e = fresh({ 'a.txt': 'a\n' });
  commitAll(e, 'base');
  e.seedRemote('origin', URL);
  e.upstream.main = 'origin/main';
  e.remoteCommit('origin', 'main', 'commit distant', { 'b.txt': 'b\n' });
  e.work['a.txt'] = 'local\n';
  commitAll(e, 'commit local');
  const res = e.run('git push');
  assert.match(res.lines.map(l => l.text).join('\n'), /rejeté|non-fast-forward/);
});

test('fetch puis pull : récupère un commit créé sur GitHub', () => {
  const e = fresh({ 'README.md': 'base\n' });
  commitAll(e, 'base');
  e.seedRemote('origin', URL);
  e.upstream.main = 'origin/main';
  e.remoteCommit('origin', 'main', 'recette distante', { 'README.md': 'base\ncitron\n' });

  e.run('git fetch origin');
  assert.ok(e.remoteRefs['origin/main']);
  assert.notEqual(e.remoteRefs['origin/main'], e.branches.main);
  assert.equal(e.work['README.md'], 'base\n');

  e.run('git pull origin main');
  assert.equal(e.work['README.md'], 'base\ncitron\n');
  assert.equal(e.branches.main, e.remotes.origin.branches.main);
  assert.equal(e.statusInfo().clean, true);
});

test('clone : crée la copie de travail, origin et le suivi', () => {
  const source = new GitEngine();
  source.run('git init');
  source.work['README.md'] = 'bonjour\n';
  commitAll(source, 'base');
  source.work['README.md'] = 'bonjour\nmonde\n';
  commitAll(source, 'suite');
  const snap = source.snapshot();

  const e = new GitEngine();
  e.cloneSource = { url: URL, branches: snap.branches, commits: snap.commits };
  const res = e.run('git clone ' + URL);
  assert.match(res.lines.map(l => l.text).join('\n'), /cloné/);
  assert.equal(e.initialized, true);
  assert.equal(e.remotes.origin.url, URL);
  assert.equal(e.upstream.main, 'origin/main');
  assert.equal(e.work['README.md'], 'bonjour\nmonde\n');
  assert.equal(e.currentLog().length, 2);
});

test('pull request : création, fusion sur GitHub puis récupération locale', () => {
  const e = fresh({ 'README.md': 'base\n' });
  commitAll(e, 'base');
  e.seedRemote('origin', URL);
  e.upstream.main = 'origin/main';

  e.run('git switch -c recette');
  e.work['README.md'] = 'base\ncitron\n';
  commitAll(e, 'ajoute citron');
  e.run('git push -u origin recette');

  const created = e.run('gh pr create --title "Ajoute citron" --head recette --base main');
  assert.match(created.lines.map(l => l.text).join('\n'), /#1/);
  assert.equal(e.github.pullRequests[0].state, 'open');

  e.run('gh pr merge 1');
  assert.equal(e.github.pullRequests[0].state, 'merged');
  assert.equal(e.remotes.origin.branches.main, e.remotes.origin.branches.recette);

  e.run('git switch main');
  e.run('git pull origin main');
  assert.equal(e.work['README.md'], 'base\ncitron\n');
  assert.equal(e.branches.main, e.remotes.origin.branches.main);
  assert.equal(e.statusInfo().clean, true);
});

test('gh pr merge --squash : un seul parent et le contenu de la branche', () => {
  const e = fresh({ 'a.txt': 'base\n' });
  commitAll(e, 'base');
  e.seedRemote('origin', URL);
  e.upstream.main = 'origin/main';
  e.run('git switch -c fonction');
  e.work['a.txt'] = 'base\nplus\n';
  commitAll(e, 'ajout');
  e.run('git push -u origin fonction');
  e.run('gh pr create --title "Ajout" --head fonction --base main');
  e.run('gh pr merge 1 --squash');
  const main = e.remotes.origin.branches.main;
  assert.equal(e.remotes.origin.commits[main].parents.length, 1);
  assert.equal(e.remotes.origin.commits[main].tree['a.txt'], 'base\nplus\n');
});
