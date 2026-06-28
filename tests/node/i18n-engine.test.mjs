/**
 * cli/utils/i18n-engine.mjs 单元测试
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {
  loadMainConfig,
  loadAllTranslations,
  applyTranslation,
  applyCopyFiles,
  printStats,
  ROOT_DIR,
  TRANSLATIONS_DIR,
} from '../../cli/utils/i18n-engine.mjs';

// ── helpers ──

async function mkTmpDir() {
  return fs.mkdtemp(path.join(os.tmpdir(), 'i18n-test-'));
}

// ── constants ──

describe('exported constants', () => {
  it('ROOT_DIR is an absolute path that exists', async () => {
    assert.ok(path.isAbsolute(ROOT_DIR));
    await fs.access(ROOT_DIR);
  });

  it('TRANSLATIONS_DIR ends with translations/', () => {
    assert.ok(TRANSLATIONS_DIR.endsWith(path.join('translations')));
  });
});

// ── loadMainConfig ──

describe('loadMainConfig', () => {
  it('returns an object with a modules property', async () => {
    const config = await loadMainConfig();
    assert.equal(typeof config, 'object');
    assert.ok(config.modules, 'config should have a modules property');
    assert.ok(Object.keys(config.modules).length > 0, 'modules should not be empty');
  });

  it('modules values are arrays of file paths', async () => {
    const config = await loadMainConfig();
    for (const [category, files] of Object.entries(config.modules)) {
      assert.ok(Array.isArray(files), `modules.${category} should be an array`);
      for (const file of files) {
        assert.equal(typeof file, 'string');
        assert.ok(file.endsWith('.json'), `${file} should be a .json file`);
      }
    }
  });
});

// ── loadAllTranslations ──

describe('loadAllTranslations', () => {
  it('loads translations from the real config', async () => {
    const config = await loadMainConfig();
    const translations = await loadAllTranslations(config);
    assert.ok(translations.length > 0, 'should load at least one translation');
    for (const t of translations) {
      assert.ok(t.category, 'each translation should have a category');
      assert.ok(t.configFile, 'each translation should have a configFile');
    }
  });

  it('each translation has description and either replacements or copyFiles', async () => {
    const config = await loadMainConfig();
    const translations = await loadAllTranslations(config);
    for (const t of translations) {
      assert.ok(t.description, `${t.configFile} should have a description`);
      const hasReplacements = t.replacements && typeof t.replacements === 'object';
      const hasCopyFiles = Array.isArray(t.copyFiles);
      assert.ok(hasReplacements || hasCopyFiles,
        `${t.configFile} should have replacements or copyFiles`);
    }
  });

  it('verbose mode does not throw', async () => {
    const config = await loadMainConfig();
    const translations = await loadAllTranslations(config, true);
    assert.ok(translations.length > 0);
  });
});

// ── applyTranslation ──

describe('applyTranslation', () => {
  let tmpDir;

  before(async () => {
    tmpDir = await mkTmpDir();
  });

  after(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('returns notFound=total when target file does not exist', async () => {
    const translation = {
      file: 'nonexistent/file.ts',
      description: 'test',
      replacements: { 'Hello': '你好' },
    };
    const stats = await applyTranslation(translation, tmpDir);
    assert.equal(stats.notFound, 1);
    assert.equal(stats.applied, 0);
    assert.equal(stats.skipped, 0);
  });

  it('applies replacements to file content', async () => {
    const targetFile = path.join(tmpDir, 'src', 'test.ts');
    await fs.mkdir(path.dirname(targetFile), { recursive: true });
    await fs.writeFile(targetFile, 'Hello World\nGoodbye World\n');

    const translation = {
      file: 'src/test.ts',
      description: 'test',
      replacements: { 'Hello': '你好', 'Goodbye': '再见' },
    };

    const stats = await applyTranslation(translation, tmpDir);
    assert.equal(stats.applied, 2);
    assert.equal(stats.skipped, 0);
    assert.equal(stats.notFound, 0);

    const content = await fs.readFile(targetFile, 'utf-8');
    assert.ok(content.includes('你好'));
    assert.ok(content.includes('再见'));
    assert.ok(!content.includes('Hello'));
    assert.ok(!content.includes('Goodbye'));
  });

  it('skips already-translated entries', async () => {
    const targetFile = path.join(tmpDir, 'src', 'already.ts');
    await fs.mkdir(path.dirname(targetFile), { recursive: true });
    await fs.writeFile(targetFile, '你好 World\n');

    const translation = {
      file: 'src/already.ts',
      description: 'test',
      replacements: { 'Hello': '你好' },
    };

    const stats = await applyTranslation(translation, tmpDir);
    assert.equal(stats.skipped, 1);
    assert.equal(stats.applied, 0);
  });

  it('reports notFound when original text is missing from file', async () => {
    const targetFile = path.join(tmpDir, 'src', 'missing.ts');
    await fs.mkdir(path.dirname(targetFile), { recursive: true });
    await fs.writeFile(targetFile, 'Something else entirely\n');

    const translation = {
      file: 'src/missing.ts',
      description: 'test',
      replacements: { 'NotInFile': '不存在' },
    };

    const stats = await applyTranslation(translation, tmpDir);
    assert.equal(stats.notFound, 1);
    assert.equal(stats.applied, 0);
  });

  it('skips __comment keys', async () => {
    const targetFile = path.join(tmpDir, 'src', 'comments.ts');
    await fs.mkdir(path.dirname(targetFile), { recursive: true });
    await fs.writeFile(targetFile, 'Hello\n');

    const translation = {
      file: 'src/comments.ts',
      description: 'test',
      replacements: {
        '__comment_test': 'this is a comment',
        'Hello': '你好',
      },
    };

    const stats = await applyTranslation(translation, tmpDir);
    assert.equal(stats.total, 1);
    assert.equal(stats.applied, 1);
  });

  it('dry-run mode does not modify files', async () => {
    const targetFile = path.join(tmpDir, 'src', 'dryrun.ts');
    await fs.mkdir(path.dirname(targetFile), { recursive: true });
    const original = 'Hello World\n';
    await fs.writeFile(targetFile, original);

    const translation = {
      file: 'src/dryrun.ts',
      description: 'test',
      replacements: { 'Hello': '你好' },
    };

    const stats = await applyTranslation(translation, tmpDir, { dryRun: true });
    assert.equal(stats.applied, 1);

    const content = await fs.readFile(targetFile, 'utf-8');
    assert.equal(content, original, 'file should not be modified in dry-run');
  });

  it('verify mode does not modify files', async () => {
    const targetFile = path.join(tmpDir, 'src', 'verify.ts');
    await fs.mkdir(path.dirname(targetFile), { recursive: true });
    const original = 'Hello World\n';
    await fs.writeFile(targetFile, original);

    const translation = {
      file: 'src/verify.ts',
      description: 'test',
      replacements: { 'Hello': '你好' },
    };

    const stats = await applyTranslation(translation, tmpDir, { verify: true });
    assert.equal(stats.applied, 1);

    const content = await fs.readFile(targetFile, 'utf-8');
    assert.equal(content, original, 'file should not be modified in verify mode');
  });

  it('applies replacements globally (replaceAll)', async () => {
    const targetFile = path.join(tmpDir, 'src', 'global.ts');
    await fs.mkdir(path.dirname(targetFile), { recursive: true });
    await fs.writeFile(targetFile, 'Hello Hello Hello\n');

    const translation = {
      file: 'src/global.ts',
      description: 'test',
      replacements: { 'Hello': '你好' },
    };

    const stats = await applyTranslation(translation, tmpDir);
    assert.equal(stats.applied, 1);

    const content = await fs.readFile(targetFile, 'utf-8');
    assert.equal(content, '你好 你好 你好\n');
  });
});

// ── applyCopyFiles ──

describe('applyCopyFiles', () => {
  let tmpDir;

  before(async () => {
    tmpDir = await mkTmpDir();
  });

  after(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('reports notFound when source file does not exist', async () => {
    const copyConfig = {
      description: 'test copy',
      copyFiles: [{ source: 'nonexistent/file.js', target: 'dest/file.js' }],
    };

    const stats = await applyCopyFiles(copyConfig, tmpDir);
    assert.equal(stats.notFound, 1);
    assert.equal(stats.applied, 0);
  });

  it('copies file from source to target', async () => {
    const sourceContent = 'console.log("test");\n';
    const sourceRelative = 'panel/test-copy-src.js';
    const sourcePath = path.join(TRANSLATIONS_DIR, sourceRelative);

    // Create the source file in translations dir temporarily
    await fs.mkdir(path.dirname(sourcePath), { recursive: true });
    await fs.writeFile(sourcePath, sourceContent);

    try {
      const copyConfig = {
        description: 'test copy',
        copyFiles: [{ source: sourceRelative, target: 'assets/test-copy-dest.js' }],
      };

      const stats = await applyCopyFiles(copyConfig, tmpDir);
      assert.equal(stats.applied, 1);

      const destContent = await fs.readFile(
        path.join(tmpDir, 'assets', 'test-copy-dest.js'), 'utf-8'
      );
      assert.equal(destContent, sourceContent);
    } finally {
      await fs.unlink(sourcePath).catch(() => {});
    }
  });

  it('skips when target already has identical content', async () => {
    const sourceContent = 'identical content\n';
    const sourceRelative = 'panel/test-skip-src.js';
    const sourcePath = path.join(TRANSLATIONS_DIR, sourceRelative);

    await fs.mkdir(path.dirname(sourcePath), { recursive: true });
    await fs.writeFile(sourcePath, sourceContent);

    const targetPath = path.join(tmpDir, 'assets', 'test-skip-dest.js');
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, sourceContent);

    try {
      const copyConfig = {
        description: 'test skip',
        copyFiles: [{ source: sourceRelative, target: 'assets/test-skip-dest.js' }],
      };

      const stats = await applyCopyFiles(copyConfig, tmpDir);
      assert.equal(stats.skipped, 1);
      assert.equal(stats.applied, 0);
    } finally {
      await fs.unlink(sourcePath).catch(() => {});
    }
  });

  it('dry-run mode does not copy files', async () => {
    const sourceRelative = 'panel/test-dry-src.js';
    const sourcePath = path.join(TRANSLATIONS_DIR, sourceRelative);

    await fs.mkdir(path.dirname(sourcePath), { recursive: true });
    await fs.writeFile(sourcePath, 'dry run content\n');

    try {
      const copyConfig = {
        description: 'test dry run',
        copyFiles: [{ source: sourceRelative, target: 'assets/test-dry-dest.js' }],
      };

      const stats = await applyCopyFiles(copyConfig, tmpDir, { dryRun: true });
      assert.equal(stats.applied, 1);

      // File should NOT exist
      await assert.rejects(
        fs.access(path.join(tmpDir, 'assets', 'test-dry-dest.js')),
        'file should not exist in dry-run mode'
      );
    } finally {
      await fs.unlink(sourcePath).catch(() => {});
    }
  });
});

// ── printStats ──

describe('printStats', () => {
  it('returns correct totals', () => {
    const origLog = console.log;
    const output = [];
    console.log = (msg) => output.push(msg);

    try {
      const allStats = [
        { file: 'a.ts', description: 'A', total: 10, applied: 3, skipped: 5, notFound: 2 },
        { file: 'b.ts', description: 'B', total: 5, applied: 1, skipped: 4, notFound: 0 },
      ];

      const result = printStats(allStats);
      assert.equal(result.totalApplied, 4);
      assert.equal(result.totalSkipped, 9);
      assert.equal(result.totalNotFound, 2);
    } finally {
      console.log = origLog;
    }
  });

  it('outputs machine-readable ##STATS## line', () => {
    const origLog = console.log;
    const output = [];
    console.log = (msg) => output.push(msg);

    try {
      const allStats = [
        { file: 'a.ts', description: 'A', total: 2, applied: 1, skipped: 1, notFound: 0 },
      ];

      printStats(allStats);
      const statsLine = output.find(l => typeof l === 'string' && l.includes('##STATS##'));
      assert.ok(statsLine, 'should output a ##STATS## line');
      assert.ok(statsLine.includes('applied=1'));
      assert.ok(statsLine.includes('existed=1'));
      assert.ok(statsLine.includes('failed=0'));
    } finally {
      console.log = origLog;
    }
  });

  it('shows dry-run message when dryRun is true', () => {
    const origLog = console.log;
    const output = [];
    console.log = (msg) => output.push(msg);

    try {
      const allStats = [
        { file: 'a.ts', description: 'A', total: 1, applied: 1, skipped: 0, notFound: 0 },
      ];

      printStats(allStats, { dryRun: true });
      const hasPreviewMsg = output.some(l => typeof l === 'string' && l.includes('预览模式'));
      assert.ok(hasPreviewMsg, 'should mention preview mode');
    } finally {
      console.log = origLog;
    }
  });

  it('shows verify message when verify is true', () => {
    const origLog = console.log;
    const output = [];
    console.log = (msg) => output.push(msg);

    try {
      const allStats = [
        { file: 'a.ts', description: 'A', total: 1, applied: 1, skipped: 0, notFound: 0 },
      ];

      printStats(allStats, { verify: true });
      const hasVerifyMsg = output.some(l => typeof l === 'string' && l.includes('验证模式'));
      assert.ok(hasVerifyMsg, 'should mention verify mode');
    } finally {
      console.log = origLog;
    }
  });

  it('shows success message when applied > 0 and not dry-run', () => {
    const origLog = console.log;
    const output = [];
    console.log = (msg) => output.push(msg);

    try {
      printStats([
        { file: 'a.ts', description: 'A', total: 1, applied: 1, skipped: 0, notFound: 0 },
      ]);
      const hasSuccess = output.some(l => typeof l === 'string' && l.includes('汉化已成功应用'));
      assert.ok(hasSuccess, 'should show success message');
    } finally {
      console.log = origLog;
    }
  });

  it('shows up-to-date message when only skipped', () => {
    const origLog = console.log;
    const output = [];
    console.log = (msg) => output.push(msg);

    try {
      printStats([
        { file: 'a.ts', description: 'A', total: 1, applied: 0, skipped: 1, notFound: 0 },
      ]);
      const hasUpToDate = output.some(l => typeof l === 'string' && l.includes('汉化已是最新'));
      assert.ok(hasUpToDate, 'should show up-to-date message');
    } finally {
      console.log = origLog;
    }
  });
});
