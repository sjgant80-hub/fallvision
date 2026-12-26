// dedup.test.mjs — the near-duplicate kernel, held to the Watch skill's frames.py vectors (test_dedup.py).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameDelta, dedupeByDeltas, framesOrdered, noNearDuplicates, DEDUP_THRESHOLD } from '../src/dedup.mjs';

const FLAT0 = Uint8Array.from([0, 0, 0, 0]);
const FLAT255 = Uint8Array.from([255, 255, 255, 255]);
const cands = (n) => Array.from({ length: n }, (_, i) => ({ index: i, timestamp_seconds: i, path: `frame_${i}.jpg`, reason: 'scene-change' }));

test('frameDelta: identical 0, mean abs diff, mismatched length Infinity', () => {
  assert.equal(frameDelta(Uint8Array.from([10, 10, 10, 10]), Uint8Array.from([10, 10, 10, 10])), 0.0);
  assert.equal(frameDelta(Uint8Array.from([0, 0, 0, 0]), Uint8Array.from([4, 0, 0, 0])), 1.0);
  assert.equal(frameDelta(Uint8Array.from([1, 2]), Uint8Array.from([1, 2, 3])), Infinity);
});

test('dedupeByDeltas: collapses an identical run to one', () => {
  const { survivors, dropped } = dedupeByDeltas(cands(5), [FLAT0, FLAT0, FLAT0, FLAT0, FLAT0], 2.0);
  assert.equal(dropped, 4);
  assert.equal(survivors.length, 1);
  assert.equal(survivors[0].index, 0);
});

test('dedupeByDeltas: keeps all distinct', () => {
  const { survivors, dropped } = dedupeByDeltas(cands(4), [FLAT0, FLAT255, FLAT0, FLAT255], 2.0);
  assert.equal(dropped, 0);
  assert.deepEqual(survivors.map((s) => s.index), [0, 1, 2, 3]);
});

test('dedupeByDeltas: compares against last KEPT (A,A,B,B,A -> [0,1,2])', () => {
  const { survivors, dropped } = dedupeByDeltas(cands(5), [FLAT0, FLAT0, FLAT255, FLAT255, FLAT0], 2.0);
  assert.deepEqual(survivors.map((s) => s.index), [0, 1, 2]);
  assert.equal(dropped, 2);
});

test('dedupeByDeltas: threshold is inclusive (delta == 2.0 is a duplicate)', () => {
  const { survivors, dropped } = dedupeByDeltas(cands(2), [Uint8Array.from([0, 0, 0, 0]), Uint8Array.from([8, 0, 0, 0])], 2.0);
  assert.equal(dropped, 1);
  assert.equal(survivors.length, 1);
});

test('dedupeByDeltas: empty / single / mismatched thumb count are no-ops', () => {
  assert.deepEqual(dedupeByDeltas([], [], 2.0), { survivors: [], dropped: 0 });
  assert.equal(dedupeByDeltas(cands(1), [FLAT0], 2.0).survivors.length, 1);
  const mism = dedupeByDeltas(cands(3), [FLAT0], 2.0);
  assert.equal(mism.dropped, 0);
  assert.equal(mism.survivors.length, 3);
});

test('framesOrdered + noNearDuplicates (the F1 bar)', () => {
  const kept = [{ index: 0, timestamp_seconds: 0 }, { index: 1, timestamp_seconds: 1 }, { index: 2, timestamp_seconds: 2 }];
  assert.equal(framesOrdered(kept), true);
  assert.equal(framesOrdered([{ index: 0, timestamp_seconds: 2 }, { index: 1, timestamp_seconds: 1 }]), false);
  assert.equal(framesOrdered([{ index: 1, timestamp_seconds: 0 }]), false); // bad index
  assert.equal(noNearDuplicates([FLAT0, FLAT255, FLAT0], DEDUP_THRESHOLD), true);
  assert.equal(noNearDuplicates([FLAT0, FLAT0], DEDUP_THRESHOLD), false);
});

test('frameDelta guards: strings, null, empty, length-0 → Infinity (kill the && / || guard mutants)', () => {
  assert.equal(frameDelta('abcd', 'abcd'), Infinity); // strings are not byte arrays
  assert.equal(frameDelta(null, Uint8Array.from([1, 2])), Infinity);
  assert.equal(frameDelta(Uint8Array.from([1, 2]), null), Infinity);
  assert.equal(frameDelta(Uint8Array.from([]), Uint8Array.from([])), Infinity); // length 0 both sides
  assert.equal(frameDelta(Uint8Array.from([0, 0]), Uint8Array.from([3, 3])), 3); // exact mean
});

test('noNearDuplicates: inclusive at exactly the threshold (kill <= → <)', () => {
  const a = Uint8Array.from([0, 0, 0, 0]), b = Uint8Array.from([8, 0, 0, 0]); // mean diff 2.0
  assert.equal(noNearDuplicates([a, b], 2.0), false); // == threshold is a near-duplicate
  const c = Uint8Array.from([9, 0, 0, 0]); // mean diff 2.25 > 2
  assert.equal(noNearDuplicates([a, c], 2.0), true);
});

test('framesOrdered: equal timestamps are allowed, a null element is rejected (kill < → <= and the return mutant)', () => {
  assert.equal(framesOrdered([{ index: 0, timestamp_seconds: 5 }, { index: 1, timestamp_seconds: 5 }]), true); // non-decreasing
  assert.equal(framesOrdered([null]), false);
  assert.equal(framesOrdered([{ index: 0, timestamp_seconds: 5 }, { index: 1, timestamp_seconds: 4.999 }]), false);
});

test('total: hostile input never throws', () => {
  assert.doesNotThrow(() => frameDelta(null, undefined));
  assert.doesNotThrow(() => dedupeByDeltas(null, null));
  assert.doesNotThrow(() => framesOrdered('nope'));
  assert.doesNotThrow(() => noNearDuplicates(42));
});
