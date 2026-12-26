// transcript.test.mjs — the transcript-shape kernel, held to the Watch skill's transcribe.py vectors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseVttText, normalizeSegments, filterRange, formatTranscript, secondsFromStamp } from '../src/transcript.mjs';

test('parseVttText: optional hours, entities, independent repetition (test_release_regressions.py)', () => {
  const vtt = 'WEBVTT\n\n00:01.000 --> 00:02.000\nThank &lt;you&gt;\n\n01:00.000 --> 01:01.000\nThank &lt;you&gt;\n';
  assert.deepEqual(parseVttText(vtt), [
    { start: 1.0, end: 2.0, text: 'Thank <you>' },
    { start: 60.0, end: 61.0, text: 'Thank <you>' },
  ]);
});

test('parseVttText: skips NOTE blocks and strips tags', () => {
  const vtt = 'WEBVTT\n\nNOTE this is a note\nsecond line of note\n\n00:00.000 --> 00:03.000\n<v Speaker>Hello <b>there</b></v>\n';
  assert.deepEqual(parseVttText(vtt), [{ start: 0.0, end: 3.0, text: 'Hello there' }]);
});

test('secondsFromStamp', () => {
  assert.equal(secondsFromStamp('00:01.000'), 1.0);
  assert.equal(secondsFromStamp('01:02:03,500'), 3723.5);
});

test('normalizeSegments: valid, and rejects bad timestamps / out-of-order / empty text', () => {
  const ok = normalizeSegments({ segments: [{ start: 0, end: 1.5, text: ' hi ' }, { start: 1.5, end: 2, text: 'there' }] });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.segments, [{ start: 0, end: 1.5, text: 'hi' }, { start: 1.5, end: 2, text: 'there' }]);
  assert.equal(normalizeSegments({ segments: [{ start: 1, end: 0, text: 'x' }] }).ok, false); // end < start
  assert.equal(normalizeSegments({ segments: [{ start: 5, end: 6, text: 'a' }, { start: 1, end: 2, text: 'b' }] }).ok, false); // start < previous
  assert.equal(normalizeSegments({ segments: [{ start: 0, end: 1, text: '  ' }] }).ok, false); // empty text
  assert.equal(normalizeSegments({ segments: [{ start: true, end: 1, text: 'a' }] }).ok, false); // bool is not a number
  assert.equal(normalizeSegments('nope').ok, false);
});

test('filterRange: overlap with open ends', () => {
  const segs = [{ start: 0, end: 1, text: 'a' }, { start: 2, end: 3, text: 'b' }, { start: 4, end: 5, text: 'c' }];
  assert.deepEqual(filterRange(segs, 2, 3).map((s) => s.text), ['b']);
  assert.deepEqual(filterRange(segs, null, null).length, 3);
  assert.deepEqual(filterRange(segs, 1.5, null).map((s) => s.text), ['b', 'c']);
});

test('formatTranscript: [MM:SS] lines', () => {
  assert.equal(formatTranscript([{ start: 0, end: 1, text: 'hello' }, { start: 65, end: 66, text: 'world' }]), '[00:00] hello\n[01:05] world');
});

test('parseVttText: NOTE block skipped, named + numeric entities, overlapping same-cue merge — exact', () => {
  const vtt = 'WEBVTT\n\nNOTE skip me\nand me\n\n00:00.000 --> 00:02.000\n<v A>Hello &amp; welcome</v>\n\n00:02.000 --> 00:03.000 align:start\nHello &amp; welcome to the show\n\n00:05.000 --> 00:06.000\nUses &#60;b&#62; and &#x41;\n';
  assert.deepEqual(parseVttText(vtt), [
    { start: 0, end: 2, text: 'Hello & welcome' },
    { start: 2, end: 3, text: 'Hello & welcome to the show' },
    { start: 5, end: 6, text: 'Uses <b> and A' },
  ]);
});

test('normalizeSegments: every rejection branch, and exact rounding (kill < / || / && mutants)', () => {
  assert.deepEqual(normalizeSegments({ segments: [{ start: 0.1234567, end: 1, text: ' hi ' }] }).segments, [{ start: 0.123457, end: 1, text: 'hi' }]);
  assert.equal(normalizeSegments({ segments: [{ start: -0.0001, end: 1, text: 'a' }] }).ok, false); // start < 0
  assert.equal(normalizeSegments({ segments: [{ start: 1, end: 1, text: 'a' }] }).ok, true); // end == start allowed
  assert.equal(normalizeSegments({ segments: [{ start: 2, end: 1, text: 'a' }] }).ok, false); // end < start
  assert.equal(normalizeSegments({ segments: [{ start: 3, end: 4, text: 'a' }, { start: 2, end: 5, text: 'b' }] }).ok, false); // start < previous
  assert.equal(normalizeSegments({ segments: [{ start: 0, end: 1, text: 5 }] }).ok, false); // text not a string
  assert.equal(normalizeSegments({ segments: [{ start: NaN, end: 1, text: 'a' }] }).ok, false); // non-finite
  assert.equal(normalizeSegments({ notSegments: [] }).ok, false);
});

test('filterRange: boundary overlaps are kept (kill >= / <= mutants)', () => {
  assert.deepEqual(filterRange([{ start: 0, end: 2, text: 'a' }, { start: 2, end: 4, text: 'b' }], 2, 10).map((s) => s.text), ['a', 'b']); // a.end == lo kept
  assert.deepEqual(filterRange([{ start: 0, end: 2, text: 'a' }, { start: 4, end: 6, text: 'c' }], -5, 4).map((s) => s.text), ['a', 'c']); // c.start == hi kept
});

test('formatTranscript: minutes past 99 seconds, exact; a null text is empty, not the word "null" (kill the str == mutant)', () => {
  assert.equal(formatTranscript([{ start: 0, end: 1, text: 'x' }, { start: 125, end: 126, text: 'y' }]), '[00:00] x\n[02:05] y');
  assert.equal(formatTranscript([{ start: 0, end: 1, text: null }]), '[00:00] '); // null -> '' not 'null'
});

test('unescapeHtml via VTT: hex vs decimal, and an out-of-range codepoint stays literal (kill the === / bounds mutants)', () => {
  const dec = parseVttText('WEBVTT\n\n00:00.000 --> 00:01.000\nA &#65; and &#x42; here\n');
  assert.deepEqual(dec, [{ start: 0, end: 1, text: 'A A and B here' }]);
  const bad = parseVttText('WEBVTT\n\n00:00.000 --> 00:01.000\nover &#1114112; range\n'); // 0x110000 > 0x10ffff
  assert.deepEqual(bad, [{ start: 0, end: 1, text: 'over &#1114112; range' }]);
  const unknown = parseVttText('WEBVTT\n\n00:00.000 --> 00:01.000\nkeep &notareal; entity\n');
  assert.deepEqual(unknown, [{ start: 0, end: 1, text: 'keep &notareal; entity' }]);
});

test('numeric-entity boundaries: &#0; decodes, &#1114111; (max) decodes, a zero-length cue is kept (kill >= / <= / end>=start)', () => {
  assert.equal(parseVttText('WEBVTT\n\n00:00.000 --> 00:01.000\nnul&#0;here\n')[0].text, 'nul\u0000here'); // cp 0 >= 0
  const maxcp = parseVttText('WEBVTT\n\n00:00.000 --> 00:01.000\nmax &#1114111; cp\n')[0].text;
  assert.notEqual(maxcp, 'max &#1114111; cp'); // 0x10FFFF is the last valid codepoint -> decoded, not literal
  // a zero-length cue (end == start) is kept (end >= start)
  assert.deepEqual(parseVttText('WEBVTT\n\n00:01.000 --> 00:01.000\nflash\n'), [{ start: 1, end: 1, text: 'flash' }]);
});

test('normalizeSegments boundaries: start == 0 valid, two segments with the same start rejected (kill start<0 / start<previous)', () => {
  assert.equal(normalizeSegments({ segments: [{ start: 0, end: 1, text: 'a' }] }).ok, true); // start == 0 is valid
  assert.equal(normalizeSegments({ segments: [{ start: 1, end: 2, text: 'a' }, { start: 1, end: 3, text: 'b' }] }).ok, true); // equal start is non-decreasing
  assert.equal(normalizeSegments({ segments: [{ start: 2, end: 3, text: 'a' }, { start: 1.9, end: 3, text: 'b' }] }).ok, false); // start < previous
});

test('dedupeVtt: overlapping same-cue lines merge, distinct text does not (kill the -1 / === / || / < mutants)', () => {
  // same display (no cue settings), overlapping, second extends the first -> merged into one
  const merged = parseVttText('WEBVTT\n\n00:00.000 --> 00:02.000\nHello\n\n00:01.500 --> 00:03.000\nHello world\n');
  assert.deepEqual(merged, [{ start: 0, end: 3, text: 'Hello world' }]);
  // overlapping but UNRELATED text (not a prefix) stays as two
  const two = parseVttText('WEBVTT\n\n00:00.000 --> 00:02.000\nHello\n\n00:01.500 --> 00:03.000\nGoodbye now\n');
  assert.deepEqual(two, [{ start: 0, end: 2, text: 'Hello' }, { start: 1.5, end: 3, text: 'Goodbye now' }]);
});

test('parseVttText drops an empty-text cue, and a NOTE block hides a fake timing line (kill built && and the while !== mutants)', () => {
  // a cue whose only content is a tag -> empty text -> not a segment
  assert.deepEqual(parseVttText('WEBVTT\n\n00:00.000 --> 00:01.000\n<v Speaker></v>\n\n00:02.000 --> 00:03.000\nreal line\n'), [{ start: 2, end: 3, text: 'real line' }]);
  // a NOTE block that contains a line shaped like a timing must be skipped whole, not parsed as a cue
  assert.deepEqual(parseVttText('WEBVTT\n\nNOTE\n00:00.000 --> 00:01.000\nfake\n\n00:05.000 --> 00:06.000\nreal\n'), [{ start: 5, end: 6, text: 'real' }]);
});

test('parseVttText does not merge adjacent (non-overlapping) cues (kill the < → <= in dedupe)', () => {
  // cue2 starts exactly when cue1 ends (adjacent, not overlapping) -> two segments, even with the prefix text
  assert.deepEqual(parseVttText('WEBVTT\n\n00:00.000 --> 00:02.000\nHello\n\n00:02.000 --> 00:03.000\nHello world\n'), [
    { start: 0, end: 2, text: 'Hello' },
    { start: 2, end: 3, text: 'Hello world' },
  ]);
});

test('normalizeSegments rejects a null element without throwing; formatTranscript drops a non-numeric start (kill || → && and s && num)', () => {
  assert.equal(normalizeSegments({ segments: [null] }).ok, false);
  assert.equal(normalizeSegments({ segments: [5] }).ok, false);
  assert.equal(formatTranscript([{ start: 'x', text: 'a' }, { start: 1, text: 'b' }]), '[00:01] b'); // the non-numeric start is dropped
});

test('total: hostile input never throws', () => {
  assert.doesNotThrow(() => parseVttText(null));
  assert.doesNotThrow(() => normalizeSegments(null));
  assert.doesNotThrow(() => formatTranscript('nope'));
  assert.doesNotThrow(() => filterRange(null, 'a', {}));
});
