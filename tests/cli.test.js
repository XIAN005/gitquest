'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { levels } = require('../js/levels.js');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'cli.js');

function runCli(args, input, saveFile) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gitquest-cli-'));
  const save = saveFile || path.join(dir, 'save.json');
  const result = spawnSync(process.execPath, [CLI, '--no-color'].concat(args || []), {
    cwd: ROOT,
    input: input || '',
    encoding: 'utf8',
    timeout: 30000,
    env: Object.assign({}, process.env, { GITQUEST_SAVE: save })
  });
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  return result;
}

test('CLI : --help et --version', () => {
  const help = runCli(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /GitQuest CLI/);
  assert.match(help.stdout, /--mission/);

  const version = runCli(['--version']);
  assert.equal(version.status, 0);
  assert.match(version.stdout.trim(), /^\d+\.\d+\.\d+$/);
});

test('CLI : une mission GitHub peut être terminée', () => {
  const result = runCli(['--mission', '12'], 'git remote add origin https://github.com/joueur/recipe-book.git\nquit\n');
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Mission accomplie/);
  assert.match(result.stdout, /pont vers GitHub/);
});

test('CLI : le parcours complet des 16 missions est jouable', () => {
  let input = '';
  levels.forEach(function (level, i) {
    input += level.solution.join('\n') + '\n';
    if (i < levels.length - 1) input += 'next\n';
  });
  input += 'next\nquit\n';

  const result = runCli([], input);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /BRAVO, TU PARLES GIT ET GITHUB/);
  assert.match(result.stdout, /16 missions/);
});
