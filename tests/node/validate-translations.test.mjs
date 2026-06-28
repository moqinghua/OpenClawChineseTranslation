/**
 * scripts/validate-translations.mjs 单元测试
 *
 * Tests the validation script via subprocess since it uses top-level await.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const SCRIPT = path.resolve('scripts/validate-translations.mjs');

async function mkTmpDir() {
  return fs.mkdtemp(path.join(os.tmpdir(), 'validate-test-'));
}

describe('validate-translations CLI', () => {
  it('exits with error when --upstream is missing', () => {
    assert.throws(() => {
      execFileSync('node', [SCRIPT], { encoding: 'utf-8', stdio: 'pipe' });
    }, (err) => {
      assert.ok(err.stderr.includes('用法:'));
      return true;
    });
  });

  it('exits with error when --upstream has no value', () => {
    assert.throws(() => {
      execFileSync('node', [SCRIPT, '--upstream'], { encoding: 'utf-8', stdio: 'pipe' });
    }, (err) => {
      assert.ok(err.stderr.includes('用法:'));
      return true;
    });
  });
});

describe('validate-translations with mock upstream', () => {
  let tmpDir;

  before(async () => {
    tmpDir = await mkTmpDir();

    // Read the real config to know which files to create
    const configPath = path.resolve('translations/config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));

    // For each translation file, read its target and create a mock source
    for (const [, files] of Object.entries(config.modules)) {
      for (const file of files.slice(0, 3)) {
        const transPath = path.resolve('translations', file);
        try {
          const trans = JSON.parse(await fs.readFile(transPath, 'utf-8'));
          if (trans.file) {
            const targetPath = path.join(tmpDir, trans.file);
            await fs.mkdir(path.dirname(targetPath), { recursive: true });
            // Create a file with some of the replacement keys
            const keys = Object.keys(trans.replacements || {})
              .filter(k => !k.startsWith('__comment'));
            await fs.writeFile(targetPath, keys.join('\n'));
          }
        } catch {
          // Skip files we can't process
        }
      }
    }
  });

  after(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('runs against mock upstream and produces output', () => {
    let stdout;
    try {
      stdout = execFileSync('node', [SCRIPT, '--upstream', tmpDir], {
        encoding: 'utf-8',
        cwd: path.resolve('.'),
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      // May exit non-zero but still produces output
      stdout = err.stdout || '';
    }
    assert.ok(stdout.includes('验证结果') || stdout.includes('匹配'),
      'output should contain validation results');
  });

  it('reports match statistics', () => {
    let stdout;
    try {
      stdout = execFileSync('node', [SCRIPT, '--upstream', tmpDir], {
        encoding: 'utf-8',
        cwd: path.resolve('.'),
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      stdout = err.stdout || '';
    }
    assert.ok(stdout.includes('匹配率'), 'should report match rate');
  });
});
