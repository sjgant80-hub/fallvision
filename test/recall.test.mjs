// recall.test.mjs — grounded Q&A over a transcript: the-weave's recall, fed the transcript segments as notes.
// A supported question is answered with a verbatim quote and a cited source; an unsupported question is refused.
// This is the F3 bar and it is the vendored kernel, re-proven here on transcript shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, recall, verdict } from '../vendor/weave/recall.mjs';

// a transcript, as FallVision hands it to recall: one note per segment, text = the line, id = the segment index.
const segments = [
  { id: 0, start: 1, end: 3, text: 'The robot walks across the empty hall toward the door.' },
  { id: 1, start: 3, end: 6, text: 'A second robot repairs the broken staircase with a welding torch.' },
  { id: 2, start: 6, end: 9, text: 'They argue about whether the machine city is real or a dream.' },
];
const items = segments.map((s) => ({ id: s.id, topic: 0, text: s.text }));
const topics = ['transcript'];
const index = buildIndex(items);

test('a supported question is answered with a verbatim transcript quote and a cited source', () => {
  const res = recall(index, items, topics, 'what does the second robot repair?');
  assert.equal(res.refused, false);
  assert.ok(res.quote && res.quote.length > 0);
  // the quoted stretch is verbatim inside a real segment
  const inSome = segments.some((s) => s.text.includes(res.quote));
  assert.equal(inSome, true, `quote must be verbatim: ${res.quote}`);
  const v = verdict(res, items, 'what does the second robot repair?');
  assert.equal(v.refused, false);
  assert.equal(v.quotesOk, true);
  assert.equal(v.inNamedNote, true);
});

test('an unsupported question is refused, not answered (0 invented)', () => {
  const res = recall(index, items, topics, 'what is the stock price of the company that made the robot?');
  assert.equal(res.refused, true);
  const v = verdict(res, items, 'what is the stock price of the company that made the robot?');
  assert.equal(v.refused, true);
  // a refusal cites nothing fabricated: no ungrounded quotes
  assert.deepEqual(v.ungrounded, []);
});

test('total: hostile input never throws', () => {
  assert.doesNotThrow(() => recall(null, null, null, null));
  assert.doesNotThrow(() => verdict(null, null, null));
});
