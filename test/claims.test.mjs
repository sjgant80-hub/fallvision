// claims.test.mjs — the FallVision claim judge, ruling on a recorded run. Each claim passes on a whole run and fails
// the moment its bar is missed, and is PENDING with no data. This is regression memory for the gate: a mutated
// comparison must flip a verdict a test here checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdicts, receipts, CLAIMS } from '../src/claims.mjs';

const GREEN = {
  seal: 'abc', clip: { label: 'clip', source: 'fixture/clip.webm' },
  frames: { kept: [{ index: 0, timestamp_seconds: 1 }, { index: 1, timestamp_seconds: 3 }], candidates: 5, dropped: 3, ordered: true, noNearDuplicates: true },
  evidence: [
    { shapeOk: true, verified: true, crossed: { match: true, held_as: 'provisional' } },
    { shapeOk: true, verified: true, crossed: { match: true, held_as: 'provisional' } },
  ],
  qa: [
    { question: 'supported?', supported: true, refused: false, cited: true, quotesOk: true, inNamedNote: true },
    { question: 'unsupported?', supported: false, refused: true, cited: false, quotesOk: true, inNamedNote: false },
  ],
  walk: { cloud_off: { requests: 12, cross_origin: 0, with_body: 0 }, control: { caught: true } },
  gate: { files: 5, mutants: 40, killed: 40, baselined: [], fuzz_fns: 6, fuzz_throws: 0 },
  upstream: { scripts_identical: true, test_files: 16 },
  compression: { transcript: { ratio: 3.1, roundtrip: true }, frames: { ratio: 64, roundtrip: true } },
};
const by = (vs, id) => vs.find((v) => v.id === id);

test('a whole green run passes all seven claims', () => {
  const vs = verdicts(GREEN);
  assert.equal(vs.length, 7);
  for (const id of ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7']) assert.equal(by(vs, id).pass, true, `${id} should pass: ${by(vs, id).result}`);
});

test('F1 fails when frames are out of order or a near-duplicate survives', () => {
  assert.equal(by(verdicts({ ...GREEN, frames: { ...GREEN.frames, ordered: false } }), 'F1').pass, false);
  assert.equal(by(verdicts({ ...GREEN, frames: { ...GREEN.frames, noNearDuplicates: false } }), 'F1').pass, false);
});

test('F2 fails when any evidence line is not verified or did not cross', () => {
  const bad = { ...GREEN, evidence: [GREEN.evidence[0], { shapeOk: true, verified: false, crossed: { match: true, held_as: 'provisional' } }] };
  assert.equal(by(verdicts(bad), 'F2').pass, false);
  const notCrossed = { ...GREEN, evidence: [{ shapeOk: true, verified: true, crossed: { match: false, held_as: 'refused' } }] };
  assert.equal(by(verdicts(notCrossed), 'F2').pass, false);
});

test('F3 fails when an unsupported question is answered or anything is invented', () => {
  const answered = { ...GREEN, qa: [GREEN.qa[0], { supported: false, refused: false, cited: true, quotesOk: true, inNamedNote: true }] };
  assert.equal(by(verdicts(answered), 'F3').pass, false);
  const invented = { ...GREEN, qa: [{ supported: true, refused: false, cited: true, quotesOk: false, inNamedNote: true }, GREEN.qa[1]] };
  assert.equal(by(verdicts(invented), 'F3').pass, false);
});

test('F3 still passes when the grounder conservatively refuses a supported question (safety holds, nothing invented)', () => {
  const conservative = { ...GREEN, qa: [
    { supported: true, refused: false, cited: true, quotesOk: true, inNamedNote: true },  // one supported answered
    { supported: true, refused: true, cited: false, quotesOk: true, inNamedNote: false }, // one supported refused (cautious)
    { supported: false, refused: true, cited: false, quotesOk: true, inNamedNote: false },
  ] };
  assert.equal(by(verdicts(conservative), 'F3').pass, true);
  // but if NONE of the supported are answered, it is refusing everything -> not a working grounder -> fail
  const refusesAll = { ...GREEN, qa: [
    { supported: true, refused: true, quotesOk: true, inNamedNote: false },
    { supported: false, refused: true, quotesOk: true, inNamedNote: false },
  ] };
  assert.equal(by(verdicts(refusesAll), 'F3').pass, false);
});

test('F4 fails on any cross-origin request or an un-caught control', () => {
  assert.equal(by(verdicts({ ...GREEN, walk: { cloud_off: { requests: 12, cross_origin: 1, with_body: 0 }, control: { caught: true } } }), 'F4').pass, false);
  assert.equal(by(verdicts({ ...GREEN, walk: { cloud_off: { requests: 12, cross_origin: 0, with_body: 0 }, control: { caught: false } } }), 'F4').pass, false);
});

test('F5 fails when a mutant survives un-baselined or a kernel throws', () => {
  assert.equal(by(verdicts({ ...GREEN, gate: { ...GREEN.gate, killed: 39 } }), 'F5').pass, false);
  assert.equal(by(verdicts({ ...GREEN, gate: { ...GREEN.gate, fuzz_throws: 1 } }), 'F5').pass, false);
  // a survivor baselined with a reason (witness counts it under "ignored") still passes
  assert.equal(by(verdicts({ ...GREEN, gate: { ...GREEN.gate, killed: 39, ignored: 1 } }), 'F5').pass, true);
  assert.equal(by(verdicts({ ...GREEN, gate: { ...GREEN.gate, killed: 39, ignored: 0 } }), 'F5').pass, false); // a real survivor, not baselined
});

test('claims are PENDING with no run, and receipts are empty', () => {
  for (const v of verdicts(null)) assert.equal(v.pass, null);
  for (const v of verdicts(undefined)) assert.equal(v.pass, null);
  assert.deepEqual(receipts(null), []);
});

test('receipts summarise a run and cite their source', () => {
  const rc = receipts(GREEN);
  assert.ok(rc.length >= 4);
  for (const r of rc) { assert.ok(r.label && r.src); }
  assert.equal(CLAIMS.length, 7);
});

test('every claim is PENDING (null, never a throw) when its sub-data is missing or wrong-shaped (kill the || guard mutants)', () => {
  assert.doesNotThrow(() => verdicts({}));
  assert.equal(by(verdicts({}), 'F1').pass, null);
  assert.equal(by(verdicts({ frames: {} }), 'F1').pass, null); // kept not an array
  assert.equal(by(verdicts({ frames: { kept: 'x' } }), 'F1').pass, null);
  assert.equal(by(verdicts({ evidence: 'x' }), 'F2').pass, null);
  assert.equal(by(verdicts({ qa: [] }), 'F3').pass, null);
  assert.equal(by(verdicts({ walk: {} }), 'F4').pass, null); // no cloud_off
  assert.equal(by(verdicts({ gate: 5 }), 'F5').pass, null);
  assert.equal(by(verdicts({ upstream: 5 }), 'F6').pass, null);
  assert.equal(by(verdicts({ compression: { transcript: {} } }), 'F7').pass, null); // no frames half
});

test('F1 fails with no frames; F2 fails with no evidence lines (kill length > 0 → >= 0)', () => {
  assert.equal(by(verdicts({ ...GREEN, frames: { kept: [], candidates: 0, dropped: 0, ordered: true, noNearDuplicates: true } }), 'F1').pass, false);
  assert.equal(by(verdicts({ ...GREEN, evidence: [] }), 'F2').pass, false);
});

test('F3 needs both a supported-answered and an unsupported question (kill the length > 0 mutants)', () => {
  assert.equal(by(verdicts({ ...GREEN, qa: [{ supported: true, refused: false, quotesOk: true, inNamedNote: true }] }), 'F3').pass, false); // no unsupported
  assert.equal(by(verdicts({ ...GREEN, qa: [{ supported: false, refused: true, quotesOk: true, inNamedNote: false }] }), 'F3').pass, false); // none answered
});

test('F5 needs a positive mutant count; F6 needs identical scripts and the full suite; F7 needs a ratio above 1', () => {
  assert.equal(by(verdicts({ ...GREEN, gate: { ...GREEN.gate, mutants: 0, killed: 0 } }), 'F5').pass, false);
  assert.equal(by(verdicts({ ...GREEN, upstream: { scripts_identical: false, test_files: 16 } }), 'F6').pass, false);
  assert.equal(by(verdicts({ ...GREEN, upstream: { scripts_identical: true, test_files: 15 } }), 'F6').pass, false);
  assert.equal(by(verdicts({ ...GREEN, compression: { transcript: { ratio: 1, roundtrip: true }, frames: { ratio: 64, roundtrip: true } } }), 'F7').pass, false);
  assert.equal(by(verdicts({ ...GREEN, compression: { transcript: { ratio: 3, roundtrip: false }, frames: { ratio: 64, roundtrip: true } } }), 'F7').pass, false);
});

test('receipts, exact (kill the === / count mutants)', () => {
  const rc = receipts(GREEN);
  assert.equal(rc.length, 5);
  assert.deepEqual(rc.map((r) => [r.was, r.now, r.src]), [
    ['5', '2', 'data/run.json'],   // 5 candidates -> 2 kept frames
    ['0', '2', 'data/run.json'],   // 0 -> 2 evidence lines
    ['2', '1', 'data/run.json'],   // 2 questions asked -> 1 answered
    ['40', '40', 'data/gates.json'], // 40 mutants -> 40 caught
    ['12', '0', 'data/walk.json'], // 12 requests -> 0 cross-origin
  ]);
});

test('F4 fails on a request with a body or an absent control; F7 fails when the FRAMES ratio is 1 (kill the && / f.ratio mutants)', () => {
  assert.equal(by(verdicts({ ...GREEN, walk: { cloud_off: { requests: 12, cross_origin: 0, with_body: 1 }, control: { caught: true } } }), 'F4').pass, false);
  assert.equal(by(verdicts({ ...GREEN, walk: { cloud_off: { requests: 12, cross_origin: 0, with_body: 0 } } }), 'F4').pass, false); // no control object
  assert.equal(by(verdicts({ ...GREEN, compression: { transcript: { ratio: 3, roundtrip: true }, frames: { ratio: 1, roundtrip: true } } }), 'F7').pass, false);
  assert.equal(by(verdicts({ ...GREEN, compression: { transcript: { ratio: 3, roundtrip: true }, frames: { ratio: 64, roundtrip: false } } }), 'F7').pass, false);
});

test('F1 result says "near-duplicate" singular when exactly one dropped (kill the === 1 pluralization mutant)', () => {
  assert.match(by(verdicts({ ...GREEN, frames: { ...GREEN.frames, dropped: 1 } }), 'F1').result, /1 near-duplicate dropped/);
  assert.match(by(verdicts({ ...GREEN, frames: { ...GREEN.frames, dropped: 3 } }), 'F1').result, /3 near-duplicates dropped/);
});

test('receipts counts answered vs refused exactly, and drops a receipt whose data is absent/wrong-shaped (kill the receipt === / guard mutants)', () => {
  const twoAnswered = { ...GREEN, qa: [
    { supported: true, refused: false, quotesOk: true, inNamedNote: true },
    { supported: true, refused: false, quotesOk: true, inNamedNote: true },
    { supported: false, refused: true, quotesOk: true, inNamedNote: false },
  ] };
  const qaRow = receipts(twoAnswered).find((r) => /questions asked/.test(r.label));
  assert.deepEqual([qaRow.was, qaRow.now], ['3', '2']); // 3 asked, 2 answered
  // a frames field that is not an array produces NO frames receipt
  assert.equal(receipts({ ...GREEN, frames: { kept: 'notarray' } }).length, 4);
  // an absent walk produces no walk receipt
  assert.ok(!receipts({ ...GREEN, walk: null }).some((r) => r.src === 'data/walk.json'));
});

test('verdicts never throws on a null qa element and still rules (kill the filter && mutants)', () => {
  assert.doesNotThrow(() => verdicts({ ...GREEN, qa: [null, { supported: true, refused: false, quotesOk: true, inNamedNote: true }, { supported: false, refused: true, quotesOk: true, inNamedNote: false }] }));
});

test('result strings carry the exact counts (kill the === / && count mutants that only show in the text)', () => {
  assert.equal(by(verdicts(GREEN), 'F3').result, '1/1 supported questions answered with a cited quote; 1/1 unsupported refused; 0 invented');
  assert.equal(by(verdicts(GREEN), 'F4').result, 'cloud off: 12 requests, 0 to another origin, 0 carrying the video; phone-home control caught');
  // the answered/refused/invented counts move with the data
  const mixed = { ...GREEN, qa: [
    { supported: true, refused: false, quotesOk: true, inNamedNote: true },
    { supported: true, refused: true, quotesOk: true, inNamedNote: false },
    { supported: false, refused: true, quotesOk: true, inNamedNote: false },
    { supported: false, refused: false, quotesOk: false, inNamedNote: true },
  ] };
  assert.equal(by(verdicts(mixed), 'F3').result, '1/2 supported questions answered with a cited quote; 1/2 unsupported refused; 1 invented');
});

test('the qa receipt label carries the exact refused/invented counts (kill the label count mutants)', () => {
  const qaRow = receipts(GREEN).find((r) => /questions asked/.test(r.label));
  assert.equal(qaRow.label, 'questions asked, then answered with a verbatim quote (1 refused for want of support, 0 invented)');
  // two refused -> the label shows 2 (kills refused === true count mutant)
  const twoRef = { ...GREEN, qa: [{ supported: true, refused: false, quotesOk: true, inNamedNote: true }, { supported: false, refused: true, quotesOk: true, inNamedNote: false }, { supported: false, refused: true, quotesOk: true, inNamedNote: false }] };
  assert.equal(receipts(twoRef).find((r) => /questions asked/.test(r.label)).label, 'questions asked, then answered with a verbatim quote (2 refused for want of support, 0 invented)');
});

test('the F3 answered count needs a verbatim quote AND the named note (kill both && in the answered filter)', () => {
  // A answered; B refused:false but quotesOk:false (invented); C refused:false but inNamedNote:false — only A counts
  const abc = { ...GREEN, qa: [
    { supported: true, refused: false, quotesOk: true, inNamedNote: true },
    { supported: true, refused: false, quotesOk: false, inNamedNote: true },
    { supported: true, refused: false, quotesOk: true, inNamedNote: false },
    { supported: false, refused: true, quotesOk: true, inNamedNote: false },
  ] };
  assert.equal(by(verdicts(abc), 'F3').result, '1/3 supported questions answered with a cited quote; 1/1 unsupported refused; 1 invented');
});
