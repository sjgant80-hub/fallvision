// frameface.test.mjs — a frame thumbnail folds to a 12-byte face through twelve-faces, and back, exactly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faceBytes, frameFace, facesRoundTrip } from '../src/frameface.mjs';
import { unfoldCode } from '../vendor/twelve-faces/fold12.mjs';

const thumb = (fn) => Uint8Array.from({ length: 16 * 16 * 3 }, (_, i) => fn(i) & 255);

test('faceBytes: 12 bytes for a 768-number thumbnail, 12 zeros otherwise', () => {
  assert.equal(faceBytes(thumb((i) => i)).length, 12);
  assert.deepEqual([...faceBytes(Uint8Array.from([1, 2, 3]))], new Array(12).fill(0));
});

test('frameFace round-trips: fold then unfold gives the 12 bytes back', () => {
  const t = thumb((i) => (i * 37) % 251);
  const f = frameFace(t);
  assert.ok(f && typeof f.face === 'bigint');
  assert.equal(facesRoundTrip(t), true);
  assert.deepEqual([...unfoldCode(f.face)], [...f.bytes]);
});

test('a changed frame yields a different face (a fingerprint)', () => {
  const a = frameFace(thumb(() => 10));
  const b = frameFace(thumb((i) => (i < 400 ? 10 : 200)));
  assert.notEqual(a.face, b.face);
});

test('faceBytes exact: a per-pixel luma gradient and a flat fill (kill loop-bound and +1/-1 mutants)', () => {
  const grad = Uint8Array.from({ length: 768 }, (_, i) => Math.floor(i / 3) & 255); // pixel p has luma ~p
  assert.deepEqual([...faceBytes(grad)], [11, 32, 53, 75, 96, 117, 139, 160, 181, 203, 224, 245]);
  const flat = Uint8Array.from({ length: 768 }, () => 100);
  assert.deepEqual([...faceBytes(flat)], new Array(12).fill(100));
});

test('frameFace exact: face integer, shield and bytes for a fixed thumbnail', () => {
  const t = Uint8Array.from({ length: 768 }, (_, i) => (i * 37) % 251);
  const f = frameFace(t);
  assert.equal(f.face, 105381322782712798778038264557n);
  assert.equal(f.shield, 12);
  assert.deepEqual([...f.bytes], [121, 130, 119, 131, 120, 126, 123, 123, 128, 121, 130, 124]);
});

test('facesRoundTrip holds for valid thumbnails, including a wrong-size one (its zero-signature folds too)', () => {
  assert.equal(facesRoundTrip(Uint8Array.from({ length: 768 }, (_, i) => i & 255)), true);
  assert.equal(facesRoundTrip(Uint8Array.from({ length: 768 }, () => 200)), true);
});

test('total: hostile input never throws', () => {
  assert.doesNotThrow(() => faceBytes(null));
  assert.doesNotThrow(() => frameFace('nope'));
  assert.doesNotThrow(() => facesRoundTrip(undefined));
});
