/**
 * scripts/detect-untranslated.mjs 单元测试
 *
 * This script has top-level execution, so we test via subprocess
 * and by re-implementing the pure helper functions for direct testing.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const SCRIPT = path.resolve('scripts/detect-untranslated.mjs');

async function mkTmpDir() {
  return fs.mkdtemp(path.join(os.tmpdir(), 'detect-test-'));
}

// ── parseArgs (tested via subprocess behavior) ──

describe('detect-untranslated CLI', () => {
  it('--help prints usage and exits 0', () => {
    const result = execFileSync('node', [SCRIPT, '--help'], { encoding: 'utf-8' });
    assert.ok(result.includes('未翻译字符串检测脚本'));
    assert.ok(result.includes('--upstream'));
    assert.ok(result.includes('--clone'));
  });

  it('-h also prints help', () => {
    const result = execFileSync('node', [SCRIPT, '-h'], { encoding: 'utf-8' });
    assert.ok(result.includes('--upstream'));
  });

  it('exits with error when no --upstream specified', () => {
    assert.throws(() => {
      execFileSync('node', [SCRIPT], { encoding: 'utf-8', stdio: 'pipe' });
    }, (err) => {
      assert.ok(err.stderr.includes('请指定上游代码目录') || err.status !== 0);
      return true;
    });
  });

  it('exits with error for nonexistent upstream directory', () => {
    assert.throws(() => {
      execFileSync('node', [SCRIPT, '--upstream', '/nonexistent/path'],
        { encoding: 'utf-8', stdio: 'pipe' });
    }, (err) => {
      return err.status !== 0;
    });
  });
});

describe('detect-untranslated with mock upstream', () => {
  let tmpDir;

  before(async () => {
    tmpDir = await mkTmpDir();
    // Create a minimal upstream structure with a source file
    await fs.mkdir(path.join(tmpDir, 'src', 'cli'), { recursive: true });
    await fs.writeFile(
      path.join(tmpDir, 'src', 'cli', 'banner.ts'),
      'const title = "Welcome to OpenClaw";\n'
    );
  });

  after(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('runs against a mock upstream directory with --module cli', () => {
    let stdout;
    try {
      stdout = execFileSync('node', [SCRIPT, '--upstream', tmpDir, '--module', 'cli'], {
        encoding: 'utf-8',
        cwd: path.resolve('.'),
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      stdout = err.stdout || '';
    }
    assert.ok(stdout.includes('已加载'));
  });

  it('--json outputs valid JSON with --module cli', () => {
    let stdout;
    try {
      stdout = execFileSync('node', [SCRIPT, '--upstream', tmpDir, '--json', '--module', 'cli'], {
        encoding: 'utf-8',
        cwd: path.resolve('.'),
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      stdout = err.stdout;
    }
    const report = JSON.parse(stdout);
    assert.ok(report.summary, 'JSON should have summary');
    assert.equal(typeof report.summary.totalTranslationFiles, 'number');
    assert.equal(typeof report.summary.totalEntries, 'number');
    assert.ok(report.timestamp, 'JSON should have timestamp');
  });

  it('--module filters to a specific module', () => {
    let stdout;
    try {
      stdout = execFileSync(
        'node', [SCRIPT, '--upstream', tmpDir, '--module', 'cli', '--json'],
        { encoding: 'utf-8', cwd: path.resolve('.'), stdio: ['pipe', 'pipe', 'pipe'] }
      );
    } catch (err) {
      stdout = err.stdout;
    }
    const report = JSON.parse(stdout);
    assert.ok(report.summary.totalTranslationFiles > 0, 'cli module should have translations');
  });
});

// ── Pure function tests (re-implemented from the script) ──

describe('countUserFacingStrings (logic)', () => {
  // Re-implement the function locally for direct testing
  function countUserFacingStrings(content) {
    let count = 0;
    const htmlTextPattern = />([A-Z][a-z][a-zA-Z\s]{2,50})</g;
    const htmlMatches = content.match(htmlTextPattern);
    if (htmlMatches) count += htmlMatches.length;

    const phrasePattern = /["']([A-Z][a-z]+(?:\s[a-zA-Z/]+){1,8})["']/g;
    const phraseMatches = content.match(phrasePattern);
    if (phraseMatches) count += phraseMatches.length;

    const uiPattern = /(?:label|title|message|placeholder|hint|description|blurb)\s*[:=]\s*["'`]([^"'`]{3,})["'`]/gi;
    const uiMatches = content.match(uiPattern);
    if (uiMatches) count += uiMatches.length;

    return Math.max(0, Math.floor(count * 0.7));
  }

  it('returns 0 for empty content', () => {
    assert.equal(countUserFacingStrings(''), 0);
  });

  it('returns 0 for code with no user-facing strings', () => {
    assert.equal(countUserFacingStrings('const x = 1;\nconst y = 2;\n'), 0);
  });

  it('detects HTML tag text with multiple occurrences', () => {
    const content = '>Hello World</div>\n>Settings Page</h1>\n>User Profile</span>';
    assert.ok(countUserFacingStrings(content) > 0);
  });

  it('detects quoted English phrases with multiple occurrences', () => {
    const content = '"Token Usage", "No Data", "Save Changes"';
    assert.ok(countUserFacingStrings(content) > 0);
  });

  it('detects UI label patterns', () => {
    const content = 'label: "Enter your name"';
    assert.ok(countUserFacingStrings(content) > 0);
  });

  it('detects title patterns', () => {
    const content = 'title = "Settings Page"';
    assert.ok(countUserFacingStrings(content) > 0);
  });

  it('detects placeholder patterns with multiple occurrences', () => {
    const content = 'placeholder="Search here...", placeholder="Enter name", hint: "Type to search"';
    assert.ok(countUserFacingStrings(content) > 0);
  });
});

describe('isFileInModule (logic)', () => {
  function isFileInModule(filePath, module) {
    const moduleMap = {
      cli: ['src/cli/', 'cli/'],
      wizard: ['src/wizard/'],
      commands: ['src/commands/'],
      dashboard: ['ui/src/ui/'],
      tui: ['src/tui/'],
      daemon: ['src/daemon/'],
    };
    const prefixes = moduleMap[module] || [];
    return prefixes.some(p => filePath.startsWith(p));
  }

  it('matches cli module', () => {
    assert.ok(isFileInModule('src/cli/banner.ts', 'cli'));
    assert.ok(isFileInModule('cli/index.mjs', 'cli'));
  });

  it('matches commands module', () => {
    assert.ok(isFileInModule('src/commands/auth.ts', 'commands'));
  });

  it('matches dashboard module', () => {
    assert.ok(isFileInModule('ui/src/ui/views/chat.ts', 'dashboard'));
  });

  it('returns false for unmatched module', () => {
    assert.ok(!isFileInModule('src/cli/banner.ts', 'dashboard'));
  });

  it('returns false for unknown module', () => {
    assert.ok(!isFileInModule('src/cli/banner.ts', 'unknown'));
  });
});
