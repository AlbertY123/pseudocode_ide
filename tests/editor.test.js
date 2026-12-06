import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inLiteral, nextIndent, SYMBOLS } from '../src/language.js';
test('VCAA assignment and relational shortcuts', () => {
  assert.equal(SYMBOLS['=>'], undefined); assert.equal(SYMBOLS['<-'], '←');
  assert.equal(SYMBOLS['<='], '≤'); assert.equal(SYMBOLS['>='], '≥'); assert.equal(SYMBOLS['!='], '≠');
});
test('literal strings and comments do not transform operators', () => {
  for (const s of ['print "x =>', '// x =>', "print 'x !=", 'x ← 1 // hello', '# hi']) assert.equal(inLiteral(s), true);
  for (const s of ['x =>', 'print "hello"', 'x ← "a\\\"b"']) assert.equal(inLiteral(s), false);
});
test('nested blocks indent and closing lines dedent', () => {
  assert.equal(nextIndent('if x ≥ 2 then'), 4);
  assert.equal(nextIndent('    for i from 1 to 5'), 8);
  assert.equal(nextIndent('    print x', 'end if'), 0);
  assert.equal(nextIndent('    end if'), 4);
  assert.equal(nextIndent('else'), 4);
  assert.equal(nextIndent('define double(x):'), 4);
  assert.equal(nextIndent('print "if x then"'), 0);
});
