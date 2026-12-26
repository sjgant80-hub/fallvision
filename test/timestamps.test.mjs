// timestamps.test.mjs — the time/budget kernel, held to the Watch skill's own frames.py vectors (test_timestamps.py).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTime, formatTime, autoFps, autoFpsFocus, evenIndices, parseTimestamps, mergeFrames, MAX_FPS } from '../src/timestamps.mjs';

test('parseTime: SS, MM:SS, HH:MM:SS, blank, garbage', () => {
  assert.equal(parseTime('30'), 30);
  assert.equal(parseTime('1:05'), 65);
  assert.equal(parseTime('1:00:00'), 3600);
  assert.equal(parseTime(''), null);
  assert.equal(parseTime('   '), null);
  assert.equal(parseTime(90), 90);
  assert.throws(() => parseTime('4:bad'));
  assert.throws(() => parseTime('1:2:3:4'));
  assert.throws(() => parseTime('-5'));
  assert.throws(() => parseTime('1:60')); // seconds must be < 60
});

test('formatTime', () => {
  assert.equal(formatTime(65), '01:05');
  assert.equal(formatTime(3661), '1:01:01');
  assert.equal(formatTime(0), '00:00');
});

test('parseTimestamps: mixed, strip+dedupe, empty, garbage (test_timestamps.py)', () => {
  assert.deepEqual(parseTimestamps('30,1:05,90'), [30.0, 65.0, 90.0]);
  assert.deepEqual(parseTimestamps(' 90 , 30, 30 '), [30.0, 90.0]);
  assert.deepEqual(parseTimestamps(''), []);
  assert.deepEqual(parseTimestamps('  ,  '), []);
  assert.throws(() => parseTimestamps('4:bad'));
});

test('mergeFrames: sorts and reindexes, keeps all pinned (test_timestamps.py)', () => {
  const primary = [
    { index: 0, timestamp_seconds: 1.0, path: 'a', reason: 'scene-change' },
    { index: 1, timestamp_seconds: 5.0, path: 'b', reason: 'scene-change' },
  ];
  const pinned = [{ index: 0, timestamp_seconds: 3.0, path: 'c', reason: 'transcript-cue' }];
  const merged = mergeFrames(primary, pinned);
  assert.deepEqual(merged.map((f) => f.path), ['a', 'c', 'b']);
  assert.deepEqual(merged.map((f) => f.index), [0, 1, 2]);
  assert.equal(merged[1].reason, 'transcript-cue');
  assert.deepEqual(mergeFrames([], pinned).map((f) => f.path), ['c']);
});

test('autoFps / autoFpsFocus budgets (frames.py)', () => {
  // short full-scan clip: target max(12, round(dur)) capped at max_frames, fps <= MAX_FPS
  const [fps, target] = autoFps(10, 100);
  assert.ok(fps <= MAX_FPS);
  assert.equal(target, 12);
  assert.deepEqual(autoFps(0, 100), [1.0, 1]);
  // focused short clip: budget 18 but fps clamps to MAX_FPS, so target re-derives to round(2*3)=6 (matches _clamp_fps)
  const [ffps, ftarget] = autoFpsFocus(3, 100);
  assert.equal(ffps, MAX_FPS);
  assert.equal(ftarget, 6);
  assert.deepEqual(autoFpsFocus(0, 100), [2.0, 2]);
});

test('evenIndices: first+last kept, n>=count returns all, n<=1 returns [0]', () => {
  assert.deepEqual(evenIndices(5, 3), [0, 2, 4]);
  assert.deepEqual(evenIndices(3, 5), [0, 1, 2]);
  assert.deepEqual(evenIndices(5, 1), [0]);
  assert.deepEqual(evenIndices(10, 4), [0, 3, 6, 9]);
});

test('autoFps thresholds, exact (kill the <= boundary mutants at 30/60/180/600)', () => {
  assert.deepEqual(autoFps(30, 100), [1, 30]);
  assert.deepEqual(autoFps(60, 100), [0.6666666666666666, 40]);
  assert.deepEqual(autoFps(180, 100), [0.3333333333333333, 60]);
  assert.deepEqual(autoFps(600, 100), [0.13333333333333333, 80]);
  assert.equal(autoFps(601, 100)[1], 100);
  assert.equal(autoFps(10, 7)[1], 7); // max_frames cap bites
});

test('autoFpsFocus threshold at 60, exact (kill the <=60 boundary mutant)', () => {
  assert.deepEqual(autoFpsFocus(60, 100), [1.3333333333333333, 80]);
  assert.equal(autoFpsFocus(61, 100)[1], 100);
});

test('parseTime: null/undefined are blank (kill the || mutant), and HH:MM:SS exactly', () => {
  assert.equal(parseTime(null), null);
  assert.equal(parseTime(undefined), null);
  assert.equal(parseTime('1:00:00'), 3600);
  assert.equal(parseTime('59:59'), 3599);
  assert.equal(parseTime('0:59'), 59);
});

test('formatTime coerces a numeric STRING too (kill the toNum string-check mutant)', () => {
  assert.equal(formatTime('90'), '01:30');
  assert.equal(formatTime('3661'), '1:01:01');
});

test('mergeFrames drops a non-object element instead of indexing it (kill the filter && mutant)', () => {
  const merged = mergeFrames([{ index: 0, timestamp_seconds: 2, path: 'a' }, 0, null], [{ index: 0, timestamp_seconds: 1, path: 'b' }]);
  assert.deepEqual(merged.map((f) => f.path), ['b', 'a']);
  assert.deepEqual(merged.map((f) => f.index), [0, 1]);
});
