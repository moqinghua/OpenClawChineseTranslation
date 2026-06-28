/**
 * cli/utils/logger.mjs 单元测试
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { colors, log } from '../../cli/utils/logger.mjs';

describe('colors', () => {
  it('exports all expected ANSI color codes', () => {
    const expected = ['reset', 'bold', 'dim', 'green', 'yellow', 'red', 'cyan', 'magenta', 'blue'];
    for (const name of expected) {
      assert.equal(typeof colors[name], 'string', `colors.${name} should be a string`);
      assert.ok(colors[name].startsWith('\x1b['), `colors.${name} should be an ANSI escape`);
    }
  });

  it('reset code is \\x1b[0m', () => {
    assert.equal(colors.reset, '\x1b[0m');
  });
});

describe('log', () => {
  const methods = ['info', 'success', 'warn', 'error', 'dim', 'title'];

  it('exports all expected log methods', () => {
    for (const name of methods) {
      assert.equal(typeof log[name], 'function', `log.${name} should be a function`);
    }
  });

  for (const method of methods) {
    it(`log.${method}() writes to stdout without throwing`, () => {
      const origLog = console.log;
      let output = '';
      console.log = (msg) => { output = msg; };
      try {
        log[method]('test message');
        assert.ok(output.includes('test message'), `log.${method} should include the message`);
      } finally {
        console.log = origLog;
      }
    });
  }

  it('log.info() prefixes with cyan info icon', () => {
    const origLog = console.log;
    let output = '';
    console.log = (msg) => { output = msg; };
    try {
      log.info('hello');
      assert.ok(output.includes(colors.cyan));
      assert.ok(output.includes('hello'));
    } finally {
      console.log = origLog;
    }
  });

  it('log.error() prefixes with red error icon', () => {
    const origLog = console.log;
    let output = '';
    console.log = (msg) => { output = msg; };
    try {
      log.error('fail');
      assert.ok(output.includes(colors.red));
      assert.ok(output.includes('fail'));
    } finally {
      console.log = origLog;
    }
  });
});
