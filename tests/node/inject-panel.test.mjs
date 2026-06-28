/**
 * scripts/inject_panel_node.mjs 单元测试
 *
 * The script runs on import, so we test helper functions by
 * re-implementing them and testing subprocess behavior.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const SCRIPT = path.resolve('scripts/inject_panel_node.mjs');

// ── escapeRegex ──

describe('escapeRegex (logic)', () => {
  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  it('escapes dots', () => {
    assert.equal(escapeRegex('hello.world'), 'hello\\.world');
  });

  it('escapes asterisks', () => {
    assert.equal(escapeRegex('a*b'), 'a\\*b');
  });

  it('escapes question marks', () => {
    assert.equal(escapeRegex('a?b'), 'a\\?b');
  });

  it('escapes parentheses', () => {
    assert.equal(escapeRegex('(a)'), '\\(a\\)');
  });

  it('escapes brackets', () => {
    assert.equal(escapeRegex('[a]'), '\\[a\\]');
  });

  it('escapes backslashes', () => {
    assert.equal(escapeRegex('a\\b'), 'a\\\\b');
  });

  it('leaves normal text unchanged', () => {
    assert.equal(escapeRegex('hello world'), 'hello world');
  });

  it('handles empty string', () => {
    assert.equal(escapeRegex(''), '');
  });

  it('escapes complex regex metacharacters', () => {
    const input = '/* === marker === */';
    const escaped = escapeRegex(input);
    // Forward slash is not a regex metacharacter, only * is escaped
    assert.ok(escaped.includes('/\\*'));
    assert.ok(escaped.includes('\\*/'));
    // Verify the escaped string works as a literal regex match
    const re = new RegExp(escaped);
    assert.ok(re.test(input));
  });
});

// ── upsertMarkedBlock ──

describe('upsertMarkedBlock (logic)', () => {
  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function upsertMarkedBlock(content, marker, blockContent) {
    const block = `${marker}\n${blockContent}`;
    if (content.includes(marker)) {
      const pattern = new RegExp(`${escapeRegex(marker)}[\\s\\S]*$`);
      return {
        content: content.replace(pattern, block),
        replaced: true,
      };
    }
    return {
      content: `${content.replace(/\s*$/, '')}\n\n${block}\n`,
      replaced: false,
    };
  }

  const MARKER = '/* === TEST MARKER === */';

  it('appends block when marker not present', () => {
    const result = upsertMarkedBlock('existing code;\n', MARKER, 'new code;');
    assert.equal(result.replaced, false);
    assert.ok(result.content.includes('existing code;'));
    assert.ok(result.content.includes(MARKER));
    assert.ok(result.content.includes('new code;'));
  });

  it('replaces existing block when marker is present', () => {
    const existing = `original code;\n\n${MARKER}\nold content;`;
    const result = upsertMarkedBlock(existing, MARKER, 'updated content;');
    assert.equal(result.replaced, true);
    assert.ok(result.content.includes('original code;'));
    assert.ok(result.content.includes('updated content;'));
    assert.ok(!result.content.includes('old content;'));
  });

  it('preserves content before the marker', () => {
    const existing = `line1;\nline2;\n${MARKER}\nold;`;
    const result = upsertMarkedBlock(existing, MARKER, 'new;');
    assert.ok(result.content.startsWith('line1;\nline2;\n'));
  });

  it('trims trailing whitespace when appending', () => {
    const result = upsertMarkedBlock('code;   \n\n  ', MARKER, 'new;');
    assert.equal(result.replaced, false);
    assert.ok(result.content.startsWith('code;'));
  });
});

// ── CLI behavior ──

describe('inject_panel_node CLI', () => {
  it('exits with error when no target directory provided', () => {
    assert.throws(() => {
      execFileSync('node', [SCRIPT], { encoding: 'utf-8', stdio: 'pipe' });
    }, (err) => {
      assert.ok(err.stderr.includes('用法:'));
      return true;
    });
  });

  it('exits with error for nonexistent assets directory', () => {
    assert.throws(() => {
      execFileSync('node', [SCRIPT, '/tmp/nonexistent-openclaw'],
        { encoding: 'utf-8', stdio: 'pipe' });
    }, (err) => {
      assert.ok(err.stderr.includes('找不到 Dashboard 资源目录'));
      return true;
    });
  });
});
