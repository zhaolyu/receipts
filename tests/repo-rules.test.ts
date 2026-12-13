import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Repo rules a script can check, so no instruction file has to state them.
 * Each rule is a pure function over text: proven on a violating sample first,
 * then run over the tree.
 */

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SELF = 'tests/repo-rules.test.ts';

/** Runtime packages the auditor may depend on. Empty on purpose: the report
 *  is reproducible because it depends on nothing but Node. */
const RUNTIME_DEPENDENCIES: string[] = [];

/** Everything the auditor may import besides its own files. No network
 *  builtin and no package means no network call and no model call. */
const ALLOWED_IMPORTS = ['node:fs', 'node:path'];

interface Source {
  path: string;
  text: string;
}

function sources(...dirs: string[]): Source[] {
  const found: Source[] = [];
  for (const dir of dirs) {
    for (const entry of readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' })) {
      if (!entry.endsWith('.ts')) continue;
      const path = `${dir}/${entry.replaceAll('\\', '/')}`;
      found.push({ path, text: readFileSync(join(ROOT, path), 'utf8') });
    }
  }
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

function unlistedDependencies(pkg: { dependencies?: Record<string, string> }): string[] {
  return Object.keys(pkg.dependencies ?? {}).filter((name) => !RUNTIME_DEPENDENCIES.includes(name));
}

const IMPORT =
  /^\s*(?:import|export)\b[^;'"]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]|\b(?:import|require)\s*\(\s*['"]([^'"]+)['"]/gm;

/** Imports outside ALLOWED_IMPORTS, plus the global network calls. */
function outsideCalls(text: string): string[] {
  const hits: string[] = [];
  for (const match of text.matchAll(IMPORT)) {
    const specifier = match[1] ?? match[2] ?? match[3] ?? '';
    if (specifier.startsWith('.')) continue;
    if (!ALLOWED_IMPORTS.includes(specifier)) hits.push(specifier);
  }
  for (const match of text.matchAll(/\b(fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/g)) {
    hits.push(`${match[1]}()`);
  }
  return hits;
}

function exitCalls(text: string): number {
  return [...text.matchAll(/\bprocess\s*\.\s*exit\s*\(/g)].length;
}

function holdoutPath(text: string): boolean {
  return /EXPECTED\.md/.test(text);
}

describe('each rule catches a violation', () => {
  it('flags a runtime dependency that is not listed', () => {
    expect(unlistedDependencies({ dependencies: { yaml: '^2.0.0' } })).toEqual(['yaml']);
    expect(unlistedDependencies({})).toEqual([]);
  });

  it('flags a package, a network builtin, and a global network call', () => {
    expect(outsideCalls("import OpenAI from 'openai';")).toEqual(['openai']);
    expect(outsideCalls("import { request } from 'node:https';")).toEqual(['node:https']);
    expect(outsideCalls("import {\n  spawn,\n} from 'node:child_process';")).toEqual([
      'node:child_process',
    ]);
    expect(outsideCalls("import 'dotenv/config';")).toEqual(['dotenv/config']);
    expect(outsideCalls("const yaml = await import('yaml');")).toEqual(['yaml']);
    expect(outsideCalls("const glob = require('glob');")).toEqual(['glob']);
    expect(outsideCalls("await fetch('https://example.com');")).toEqual(['fetch()']);
    expect(
      outsideCalls("import { join } from 'node:path';\nimport { audit } from './audit.ts';"),
    ).toEqual([]);
    expect(outsideCalls("// findings sorted from 'a' to 'z'")).toEqual([]);
  });

  it('counts a process.exit call, not a mention of one', () => {
    expect(exitCalls('if (bad) process.exit(2);')).toBe(1);
    expect(exitCalls('process\n  .exit (1)')).toBe(1);
    expect(exitCalls('// the entry file is the only caller of process.exit')).toBe(0);
  });

  it('finds the holdout file name', () => {
    expect(holdoutPath("join(repoPath, 'EXPECTED.md')")).toBe(true);
    expect(holdoutPath("join(repoPath, 'SETUP.md')")).toBe(false);
  });
});

describe('the tree obeys them', () => {
  it('package.json lists no runtime dependency beyond RUNTIME_DEPENDENCIES', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
    };
    expect(unlistedDependencies(pkg)).toEqual([]);
  });

  it('the auditor imports only node:fs, node:path and its own files — no network, no model', () => {
    const offenders = sources('src', 'bin').flatMap((file) =>
      outsideCalls(file.text).map((hit) => `${file.path}: ${hit}`),
    );
    expect(offenders).toEqual([]);
  });

  it('process.exit is called once, in bin/receipts.ts; src/ returns errors as values', () => {
    const callers = sources('src', 'bin')
      .filter((file) => exitCalls(file.text) > 0)
      .map((file) => `${file.path}: ${exitCalls(file.text)}`);
    expect(callers).toEqual(['bin/receipts.ts: 1']);
  });

  it('only the fixture grader names the holdout file', () => {
    const readers = sources('src', 'bin', 'tests')
      .filter((file) => file.path !== SELF && holdoutPath(file.text))
      .map((file) => file.path);
    expect(readers).toEqual([]);
    expect(holdoutPath(readFileSync(join(ROOT, 'scripts/fixtures.ts'), 'utf8'))).toBe(true);
  });
});
