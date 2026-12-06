import test from 'node:test';
import assert from 'node:assert/strict';
import {
  integrityDigest,
  integrityMatches,
  sha512Base64,
  tarballIntegrity,
} from './tarball-integrity.mjs';

test('sha512Base64 matches the published empty-input SHA-512 vector', () => {
  const emptyHex = 'cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e';
  const expected = Buffer.from(emptyHex, 'hex').toString('base64');
  assert.equal(sha512Base64(Buffer.alloc(0)), expected);
  assert.equal(tarballIntegrity(Buffer.alloc(0)), `sha512-${expected}`);
});

test('integrity values normalize with and without the sha512 prefix', () => {
  assert.equal(integrityDigest('sha512-abc123'), 'abc123');
  assert.equal(integrityDigest('abc123'), 'abc123');
  assert.equal(integrityDigest(''), null);
  assert.equal(integrityDigest(null), null);
  assert.equal(integrityDigest(undefined), null);
});

test('integrityMatches accepts equivalent values and rejects changed content', () => {
  const left = tarballIntegrity('candidate');
  const right = tarballIntegrity('candidate');
  assert.equal(integrityMatches(left, right), true);
  assert.equal(integrityMatches(left, integrityDigest(right)), true);
  assert.equal(integrityMatches(left, tarballIntegrity('different')), false);
  assert.equal(integrityMatches(left, null), false);
  assert.equal(integrityMatches(undefined, right), false);
});
