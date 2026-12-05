import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';

const filesIn = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesIn(path) : [path];
  });

test('UI and test entry points stay in their domain/suite folders', () => {
  assert.deepEqual(readdirSync('src/components').filter(name => /\.(tsx?|css)$/.test(name)), []);
  assert.deepEqual(readdirSync('tests').filter(name => /\.test\.(ts|mjs)$/.test(name)), []);
  assert.deepEqual(readdirSync('tests/integration').filter(name => name.startsWith('browser-')), []);
  for (const directory of ['app', 'admin', 'analytics', 'auth', 'catalog', 'community', 'games', 'movie', 'pet', 'profile', 'shared', 'shell', 'world']) {
    assert(existsSync(`src/components/${directory}`), directory);
  }
});

test('local source imports still resolve after file moves, including CSS and lazy imports', () => {
  const extensions = ['', '.ts', '.tsx', '.mjs', '.js', '.css', '.json', '.png', '/index.ts', '/index.tsx'];
  const failures: string[] = [];
  for (const file of filesIn('src').filter(path => /\.tsx?$/.test(path))) {
    const info = ts.preProcessFile(readFileSync(file, 'utf8'), true, true);
    for (const { fileName: specifier } of info.importedFiles) {
      if (!specifier.startsWith('.') && !specifier.startsWith('@/')) continue;
      const base = specifier.startsWith('@/') ? resolve('src', specifier.slice(2)) : resolve(dirname(file), specifier);
      if (!extensions.some(extension => existsSync(base + extension))) failures.push(`${file}: ${specifier}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('npm entry points reference existing scripts and suite folders', () => {
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
  for (const [name, command] of Object.entries(scripts)) {
    for (const match of command.matchAll(/\b(?:scripts|tests)\/[^\s]+/g)) {
      const path = match[0];
      assert(existsSync(path.includes('*') ? dirname(path) : path), `${name}: ${path}`);
    }
  }
  assert.match(scripts.test, /tests\/unit\/\*\.test\.ts/);
  assert.match(scripts.test, /tests\/unit\/\*\.test\.mjs/);
});

test('documentation index lists every guide and its local links exist', () => {
  const index = readFileSync('docs/README.md', 'utf8');
  for (const guide of readdirSync('docs').filter(file => extname(file) === '.md' && file !== 'README.md')) {
    assert(index.includes(`](${guide})`), `${guide} missing from docs index`);
  }
  for (const file of ['README.md', 'CONTRIBUTING.md', 'docs/README.md', 'docs/project-structure.md', 'src/components/README.md', 'scripts/README.md', 'tests/README.md']) {
    for (const [, link] of readFileSync(file, 'utf8').matchAll(/\]\(([^\s)#]+)(?:#[^)]*)?\)/g)) {
      if (/^https?:/.test(link)) continue;
      assert(existsSync(resolve(dirname(file), link)), `${file}: ${link}`);
    }
  }
});
